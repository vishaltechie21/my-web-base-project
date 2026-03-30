import OpenAI from 'openai';
import dotenv from 'dotenv';
import { AI_PROMPTS } from '../config/ai/prompts.js';
import { crmDataService } from './crmDataService.js';

dotenv.config({ quiet: true });

const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';

const apiKey = process.env.OPEN_AI_API_KEY;
if (!apiKey && VERBOSE_SERVER_LOGS) {
  console.warn('⚠️ OPEN_AI_API_KEY not found. AI calling will not work.');
}

const openai = apiKey ? new OpenAI({ apiKey }) : null;

// Store conversation context per call
const conversationContexts = new Map<string, Array<{ role: 'user' | 'assistant' | 'system' | 'tool'; content: string | null; tool_calls?: unknown[]; tool_call_id?: string; name?: string }>>();

// Define OpenAI functions for CRM updates
const functions: OpenAI.Chat.Completions.ChatCompletionCreateParams['functions'] = [
  {
    name: 'update_lead_description',
    description: 'Update the lead description with summarized conversation details and requirements',
    parameters: {
      type: 'object',
      properties: {
        leadId: {
          type: 'string',
          description: 'The ID of the lead to update'
        },
        summary: {
          type: 'string',
          description: 'A concise summary of the conversation, including requirements, budget, preferences, and any important details'
        },
        requirements: {
          type: 'object',
          description: 'Structured requirements extracted from the conversation',
          properties: {
            propertyType: { type: 'string', description: 'Type of property interested in (apartment, villa, commercial, etc.)' },
            budget: { type: 'string', description: 'Budget range mentioned' },
            location: { type: 'string', description: 'Preferred location' },
            bedrooms: { type: 'string', description: 'Number of bedrooms' },
            otherRequirements: { type: 'string', description: 'Any other requirements mentioned' }
          }
        }
      },
      required: ['leadId', 'summary']
    }
  },
  {
    name: 'get_project_information',
    description: 'Get information about a specific project or property',
    parameters: {
      type: 'object',
      properties: {
        projectName: {
          type: 'string',
          description: 'Name of the project to get information about'
        }
      },
      required: ['projectName']
    }
  }
];

interface GenerateResponseParams {
  leadId?: string | undefined;
  leadData?: unknown;
  projectsData?: unknown[];
  organizationToken: string;
}

export const openAIService = {
  /**
   * Generate AI response with function calling support
   */
  generateResponse: async (
    userMessage: string,
    callSid: string,
    params: GenerateResponseParams
  ): Promise<{ text: string; functionCalls?: Record<string, unknown>[] }> => {
    if (!openai) {
      throw new Error('OpenAI not configured');
    }

    try {
      // Get or create conversation context
      const contextKey = callSid;
      let conversation: Array<{ role: 'user' | 'assistant' | 'system' | 'tool'; content: string | null; tool_calls?: unknown[]; tool_call_id?: string; name?: string }> = conversationContexts.get(contextKey) || [];

      // Add system message with CRM context
      if (conversation.length === 0) {
        let systemPrompt = AI_PROMPTS.system;

        // Add CRM data context
        if (params.leadData && typeof params.leadData === 'object') {
          const lead = params.leadData as Record<string, unknown>;
          systemPrompt += `\n\nLead Information:\n- Name: ${lead.full_name || lead.name || 'Not provided'}\n- Phone: ${lead.phone || 'Not provided'}\n- Email: ${lead.email || 'Not provided'}\n- Current Status: ${lead.status || 'Not provided'}\n- Previous Description: ${lead.description || 'None'}`;
        }

        if (params.projectsData && params.projectsData.length > 0) {
          systemPrompt += `\n\nAvailable Projects:\n${params.projectsData.map((p: unknown) => {
            const project = p as Record<string, unknown>;
            return `- ${project.name || project.project_name || 'Unknown'}: ${project.description || 'No description'}`;
          }).join('\n')}`;
        }

        conversation.push({
          role: 'system',
          content: systemPrompt
        });
      }

      // Add user message
      conversation.push({ role: 'user', content: userMessage });

      // Keep only last 15 messages
      if (conversation.length > 15) {
        conversation = conversation.slice(-15);
      }

      // Call OpenAI with function calling
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini', // Using gpt-4o-mini for better function calling
        messages: conversation as OpenAI.Chat.Completions.ChatCompletionCreateParams['messages'],
        functions: functions,
        function_call: 'auto',
        max_tokens: 200,
        temperature: 0.8,
        stream: false,
      } as OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming);

      const message = completion.choices[0]?.message;
      let responseText = message?.content || 'I apologize, but I could not generate a response.';
      const functionCalls: Record<string, unknown>[] = [];

      // Handle function calls (tool_calls in newer API)
      if (message?.tool_calls && message.tool_calls.length > 0) {
        for (const toolCall of message.tool_calls) {
          const functionName = toolCall.function.name;
          const functionArgs = JSON.parse(toolCall.function.arguments);

          if (functionName === 'update_lead_description' && params.leadId) {
            try {
              await crmDataService.updateLeadDescription(
                params.leadId,
                functionArgs.summary,
                functionArgs.requirements
              );
              functionCalls.push({ name: functionName, args: functionArgs });

              // Add function result to conversation
              conversation.push({
                role: 'assistant',
                content: null,
                tool_calls: [toolCall]
              });

              conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                name: functionName,
                content: JSON.stringify({ success: true, message: 'Lead description updated successfully' })
              });
            } catch (error) {
              console.error('Error updating lead description:', error);
            }
          } else if (functionName === 'get_project_information') {
            try {
              const projectInfo = await crmDataService.getProjectInfo(
                functionArgs.projectName,
                params.organizationToken
              );

              functionCalls.push({ name: functionName, args: functionArgs });

              // Add function result to conversation
              conversation.push({
                role: 'assistant',
                content: null,
                tool_calls: [toolCall]
              });

              conversation.push({
                role: 'tool',
                tool_call_id: toolCall.id,
                name: functionName,
                content: JSON.stringify(projectInfo || { error: 'Project not found' })
              });

              // Generate a new response with the project information
              const followUpCompletion = await openai.chat.completions.create({
                model: 'gpt-4o-mini',
                messages: conversation as Parameters<typeof openai.chat.completions.create>[0]['messages'],
                max_tokens: 200,
                temperature: 0.8,
              });

              responseText = followUpCompletion.choices[0]?.message?.content || responseText;
            } catch (error) {
              console.error('Error getting project information:', error);
            }
          }
        }
      }

      // Add AI response to context
      conversation.push({ role: 'assistant', content: responseText });
      conversationContexts.set(contextKey, conversation);

      return { text: responseText, functionCalls };
    } catch (error) {
      console.error('OpenAI API Error:', error);
      throw new Error('Failed to generate AI response');
    }
  },

  /**
   * Finalize conversation and create summary
   */
  finalizeConversation: async (callSid: string, context: Record<string, unknown>): Promise<void> => {
    const conversation = conversationContexts.get(callSid);
    if (!conversation || !context.leadId) {
      return;
    }

    try {
      // Create final summary
      const conversationText = conversation
        .filter(msg => msg.role !== 'system')
        .map(msg => `${msg.role === 'user' ? 'Lead' : 'Shalini'}: ${msg.content}`)
        .join('\n');

      if (openai) {
        const summaryCompletion = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'Summarize this phone conversation between Shalini (AI agent) and a lead. Include key requirements, budget, preferences, and any important details. Keep it concise.'
            },
            {
              role: 'user',
              content: conversationText
            }
          ],
          max_tokens: 300,
          temperature: 0.7,
        });

        const summary = summaryCompletion.choices[0]?.message?.content || '';

        // Update lead description with final summary
        await crmDataService.updateLeadDescription(
          context.leadId as string,
          summary,
          undefined
        );
      }
    } catch (error) {
      console.error('Error finalizing conversation:', error);
    }
  },

  /**
   * Clear conversation context
   */
  clearConversationContext: (callSid: string): void => {
    conversationContexts.delete(callSid);
  }
};

import OpenAI from "openai";
import fs from "fs";
import path from "path";

const openai = new OpenAI({
  apiKey: process.env.OPEN_AI_API_KEY,
});

export const openaiAudioService = {
  async generateAudio(text: string, callSid: string) {
    const fileName = `audio_${callSid}_${Date.now()}.mp3`;
    const audioDir = path.join(process.cwd(), "public/audio");
    fs.mkdirSync(audioDir, { recursive: true });
    const filePath = path.join(audioDir, fileName);

    const response = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      input: text,
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    const baseUrl =
      process.env.AI_CALLING_BASE_URL;

    if (!baseUrl) {
      throw new Error('AI_CALLING_BASE_URL is required');
    }

    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    return `${cleanBaseUrl}/audio/${fileName}`;
  },
};
import OpenAI from "openai";
import fs from "fs";
import path from "path";

const openai = new OpenAI({
  apiKey: process.env.OPEN_AI_API_KEY,
});

export const openaiAudioService = {
  async generateAudio(text: string, callSid: string) {
    const fileName = `audio_${callSid}_${Date.now()}.mp3`;
    const filePath = path.join("public/audio", fileName);

    const response = await openai.audio.speech.create({
      model: "gpt-4o-mini-tts",
      voice: "alloy",
      input: text,
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filePath, buffer);

    return `${process.env.BASE_URL}/audio/${fileName}`;
  },
};
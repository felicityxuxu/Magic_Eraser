import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function removeObject(imageBase64: string, maskBase64: string, mimeType: string) {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: mimeType,
            },
          },
          {
            inlineData: {
              data: maskBase64,
              mimeType: 'image/png', // Mask is usually PNG
            },
          },
          {
            text: "The first image is the original photo. The second image is a mask where the white areas indicate the object to be removed. Please remove the object(s) in the white areas and fill them in seamlessly with the surrounding background. Return only the edited image.",
          },
        ],
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    
    throw new Error("No image returned from Gemini");
  } catch (error) {
    console.error("Error in removeObject:", error);
    throw error;
  }
}

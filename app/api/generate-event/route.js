import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Retry function for rate limits
async function generateWithRetry(model, prompt, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await model.generateContent(prompt);
    } catch (error) {
      console.log("Gemini Error:", error);

      // Retry only for rate limit errors
      if (error.status === 429 && i < retries - 1) {
        console.log(`Retrying in 60 seconds... Attempt ${i + 1}`);

        await new Promise((resolve) => setTimeout(resolve, 60000));
      } else {
        throw error;
      }
    }
  }
}

export async function POST(req) {
  try {
    const { prompt } = await req.json();

    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 }
      );
    }

    
    const model = genAI.getGenerativeModel({
      model: "gemini-pro",
    });

    const systemPrompt = `
You are an AI event planning assistant.

Generate professional event details from the user's idea.

IMPORTANT:
- Return ONLY valid JSON
- No markdown
- No code blocks
- No explanation
- No line breaks in strings

Return this exact structure:

{
  "title": "string",
  "description": "string",
  "category": "tech",
  "suggestedCapacity": 50,
  "suggestedTicketType": "free"
}

Allowed categories:
tech, music, sports, art, food, business, health, education, gaming, networking, outdoor, community

Rules:
- Title should be catchy and professional
- Description should be 2-3 sentences
- suggestedTicketType must be "free" or "paid"
- Capacity should be a number only

User idea:
${prompt}
`;

    // Generate content with retry logic
    const result = await generateWithRetry(model, systemPrompt);

    const response = await result.response;
    const text = response.text();

    // Clean Gemini response
    let cleanedText = text.trim();

    cleanedText = cleanedText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    console.log("Gemini Response:", cleanedText);

    let eventData;

    try {
      eventData = JSON.parse(cleanedText);
    } catch (parseError) {
      console.error("JSON Parse Error:", parseError);

      return NextResponse.json(
        {
          error: "Invalid AI response format",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(eventData);
  } catch (error) {
    console.error("Error generating event:", error);

    // Better error messages
    if (error.status === 429) {
      return NextResponse.json(
        {
          error:
            "AI quota exceeded. Please wait a minute and try again.",
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      {
        error: "Failed to generate event",
      },
      { status: 500 }
    );
  }
}
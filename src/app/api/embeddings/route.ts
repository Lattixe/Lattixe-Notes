import { NextResponse } from 'next/server';
import OpenAI from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY, // Note: Using server-side env variable
});

export async function POST(req: Request) {
  try {
    const { text } = await req.json();
    
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
      encoding_format: "float",
    });

    return NextResponse.json({ embedding: response.data[0].embedding });
  } catch (error) {
    console.error('Error generating embedding:', error);
    return NextResponse.json(
      { error: 'Failed to generate embedding' },
      { status: 500 }
    );
  }
}

// Test endpoint
export async function GET() {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: "test",
      encoding_format: "float",
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error testing OpenAI connection:', error);
    return NextResponse.json(
      { error: 'Failed to connect to OpenAI' },
      { status: 500 }
    );
  }
} 
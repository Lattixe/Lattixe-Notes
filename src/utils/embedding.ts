// utils/embedding.ts
/**
 * Tests the connection to the embedding API
 * @returns Promise<boolean> - True if the connection is successful
 */
export async function testEmbeddingAPI(): Promise<boolean> {
  try {
    const response = await fetch('/api/embeddings', {
      method: 'GET',
    });
    
    if (!response.ok) {
      console.error('API test failed with status:', response.status);
      return false;
    }
    
    const data = await response.json();
    console.log('OpenAI API connection test:', data.success ? 'Successful' : 'Failed');
    return data.success === true;
  } catch (error) {
    console.error('Error testing embedding API:', error);
    return false;
  }
}

export async function createEmbedding(text: string): Promise<number[]> {
  try {
    // Call our API endpoint to generate embeddings
    const response = await fetch('/api/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text }),
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      console.error('Error from embedding API:', errorData);
      // Fallback to random vectors if API fails
      return Array.from({ length: 5 }, () => Math.random());
    }
    
    const data = await response.json();
    return data.embedding;
  } catch (error) {
    console.error('Error calling embedding API:', error);
    // Fallback to random vectors if API call fails
    return Array.from({ length: 5 }, () => Math.random());
  }
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = a.reduce((acc, val, i) => acc + val * b[i], 0);
  const magnitudeA = Math.sqrt(a.reduce((acc, val) => acc + val * val, 0));
  const magnitudeB = Math.sqrt(b.reduce((acc, val) => acc + val * val, 0));
  return dotProduct / (magnitudeA * magnitudeB);
} 
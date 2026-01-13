// Feature flags for enabling/disabling functionality
export const FEATURES = {
  USE_OPENAI_API: false, // Set to false to disable OpenAI API calls
};

// Mock data for when APIs are disabled
export const MOCK_DATA = {
  // Mock embedding as 5-dimensional vector
  embedding: [0.2, -0.5, 0.8, -0.3, 0.1],
  
  // Mock entities for NLP
  entities: [
    {
      text: "example",
      type: "concept" as const,
      position: [0, 7] as [number, number] // Explicitly type as tuple
    }
  ],
  
  // Mock summary
  summary: "Sample topic summary"
}; 
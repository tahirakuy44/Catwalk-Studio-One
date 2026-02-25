import { API_TOKENS, API_URL, VIDEO_API_URL } from '../constants';
import { ChuteRequestBody, VideoRequestBody, ChuteResponse } from '../types';

let currentTokenIndex = 0;

/**
 * Converts a File object to a Base64 string.
 * It strips the Data URI prefix to send raw base64 to the API if needed.
 */
export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove "data:image/png;base64," prefix for the API payload
      const base64String = result.split(',')[1]; 
      resolve(base64String);
    };
    reader.onerror = (error) => reject(error);
  });
};

/**
 * Converts a Blob to a Data URL string.
 */
const blobToDataURL = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

/**
 * Rotates the token index to the next available one.
 */
const rotateToken = () => {
  currentTokenIndex = (currentTokenIndex + 1) % API_TOKENS.length;
};

const handleApiResponse = async (response: Response, onLog: (msg: string) => void): Promise<ChuteResponse> => {
    const contentType = response.headers.get("Content-Type") || "";
    
    if (contentType.includes("image")) {
        const blob = await response.blob();
        const dataUrl = await blobToDataURL(blob);
        onLog("Success! Received binary image data.");
        return { image: dataUrl };
    } else if (contentType.includes("video") || contentType.includes("mp4")) {
         const blob = await response.blob();
         const dataUrl = await blobToDataURL(blob);
         onLog("Success! Received binary video data.");
         return { video: dataUrl };
    } else {
        const data = await response.json();
        onLog("Success! Received JSON data.");
        return data;
    }
}

/**
 * Shared retry logic for both Image and Video APIs.
 * It tries to execute the request. If it fails (non-200), it rotates the token and retries.
 */
const executeRequestWithRetry = async (
  url: string,
  payload: any,
  onLog: (msg: string) => void,
  type: 'Image' | 'Video'
): Promise<ChuteResponse> => {
  let attempts = 0;
  // Increase max attempts to allow cycling through the token list multiple times (e.g., 3 full cycles)
  // This is crucial when the server is at capacity, not just when a token is bad.
  const maxAttempts = API_TOKENS.length * 3;

  while (attempts < maxAttempts) {
    const token = API_TOKENS[currentTokenIndex];

    try {
      if (attempts === 0) {
        onLog(`[${type}] sending request...`);
      } else {
        onLog(`[${type}] Retrying with token ...${token.slice(-6)} (Attempt ${attempts + 1}/${maxAttempts})`);
      }

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        // Try to parse the error message from JSON or text
        const errorText = await response.text();
        let errorDetail = errorText;
        try {
            const jsonError = JSON.parse(errorText);
            if (jsonError.detail) errorDetail = jsonError.detail;
        } catch (e) {
            // keep raw text if not json
        }
        
        // Attach status to error object for logic below
        const err = new Error(errorDetail);
        (err as any).status = response.status;
        throw err;
      }

      // If successful, handle response
      return await handleApiResponse(response, onLog);

    } catch (error: any) {
      attempts++;
      
      const isCapacityError = error.message?.includes("maximum capacity") || error.status === 429 || error.status === 503;
      
      onLog(`[${type}] Error with token ...${token.slice(-6)}: ${error.message}`);

      // If we have exhausted all attempts
      if (attempts >= maxAttempts) {
        throw new Error(`All attempts failed (${maxAttempts}). Last error: ${error.message}`);
      }

      // Rotate token
      rotateToken();

      // SMART DELAY STRATEGY
      let delay = 2000; // Default 2s for normal errors

      if (isCapacityError) {
          // If server is full (429), wait significantly longer (5s to 10s) to let it cool down
          // Randomize slightly to avoid thundering herd if multiple tabs are open
          delay = 5000 + Math.random() * 5000; 
          onLog(`[${type}] Server busy (Capacity). Waiting ${(delay/1000).toFixed(1)}s before next try...`);
      } else {
          onLog(`[${type}] Switching token and retrying in 2s...`);
      }
      
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw new Error("Unexpected end of retry loop.");
};

/**
 * Invokes the Chute API (Image) with retry logic.
 */
export const invokeChute = async (
  payload: ChuteRequestBody,
  onLog: (msg: string) => void
): Promise<ChuteResponse> => {
  return executeRequestWithRetry(API_URL, payload, onLog, 'Image');
};

/**
 * Invokes the Chute API (Video) with retry logic.
 */
export const invokeVideoChute = async (
    payload: VideoRequestBody,
    onLog: (msg: string) => void
  ): Promise<ChuteResponse> => {
    return executeRequestWithRetry(VIDEO_API_URL, payload, onLog, 'Video');
  };


export interface ChuteRequestBody {
  seed: number | null;
  width: number;
  height: number;
  prompt: string;
  image_b64s: string[];
  true_cfg_scale: number;
  negative_prompt: string;
  num_inference_steps: number;
}

export interface VideoRequestBody {
  seed: number | null;
  image: string; // Single base64 image
  frames: number;
  prompt: string;
  negative_prompt: string;
  guidance_scale_2: number;
}

export interface ChuteResponse {
  images?: string[]; 
  image?: string;    
  videos?: string[];
  video?: string;
  url?: string;
  error?: string;
  [key: string]: any;
}

export interface HistoryItem {
  id: string;
  url: string;
  type: 'image' | 'video';
  timestamp: number;
  prompt: string;
  width?: number;
  height?: number;
  status?: 'processing' | 'success' | 'failed';
  previewUrl?: string;
}

export interface AppState {
  prompt: string;
  videoPrompt: string; // New separate prompt for video/motion
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  guidance: number;
  seed: number | null;
  inputImages: File[]; 
  isGenerating: boolean;
  history: HistoryItem[];
}

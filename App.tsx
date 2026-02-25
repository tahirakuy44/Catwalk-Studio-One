import React, { useState, useEffect } from 'react';
import { Aperture, Wand2, History, Trash2, Download, BookOpen, Grid, Video, Loader2, AlertCircle, RefreshCw, Film, ArrowUpFromLine, Clapperboard } from 'lucide-react';
import JSZip from 'jszip';
import { ImageUploader } from './components/ImageUploader';
import { Button } from './components/Button';
import { Input } from './components/Input';
import { PresetModal } from './components/PresetModal';
import { ConfirmationModal } from './components/ConfirmationModal';
import { invokeChute, invokeVideoChute, fileToBase64 } from './services/chuteApi';
import { saveStateToDB, loadStateFromDB, clearStateFromDB } from './services/storage';
import { DEFAULT_PARAMS, VIDEO_NEGATIVE_PROMPT, MAX_IMAGES } from './constants';
import { AppState, HistoryItem } from './types';

// Legacy key for migration
const LEGACY_STORAGE_KEY = 'qwen_editor_v2';

const App: React.FC = () => {
  const [state, setState] = useState<AppState>({
    prompt: "",
    videoPrompt: "",
    negativePrompt: "",
    width: DEFAULT_PARAMS.width,
    height: DEFAULT_PARAMS.height,
    steps: DEFAULT_PARAMS.num_inference_steps,
    guidance: DEFAULT_PARAMS.true_cfg_scale,
    seed: null,
    inputImages: [],
    isGenerating: false,
    history: []
  });

  const [isLoaded, setIsLoaded] = useState(false);
  const [showPresetModal, setShowPresetModal] = useState(false);
  const [showClearHistoryModal, setShowClearHistoryModal] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [isZipping, setIsZipping] = useState(false);

  // Console logger
  const consoleLog = (msg: string) => {
    console.log(`[QwenApp] ${msg}`);
  };

  // --- INIT: Load state from IndexedDB (with Fallback/Migration from LocalStorage) ---
  useEffect(() => {
    const initStorage = async () => {
      try {
        let loadedData = await loadStateFromDB();

        // If no data in DB, check legacy LocalStorage for migration
        if (!loadedData) {
            const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
            if (legacy) {
                consoleLog("Migrating data from LocalStorage to IndexedDB...");
                try {
                    loadedData = JSON.parse(legacy);
                    // Save to DB immediately to secure it
                    await saveStateToDB(loadedData);
                    // Clear legacy to free up memory/space
                    localStorage.removeItem(LEGACY_STORAGE_KEY);
                } catch (e) {
                    console.error("Migration failed", e);
                }
            }
        }

        if (loadedData) {
          // Filter out any stuck 'processing' items from previous session
          const validHistory = (Array.isArray(loadedData.history) ? loadedData.history : []).filter(
              (item: HistoryItem) => item.status !== 'processing'
          );

          setState(prev => ({
            ...prev,
            prompt: loadedData.prompt ?? prev.prompt,
            videoPrompt: loadedData.videoPrompt ?? prev.videoPrompt,
            negativePrompt: loadedData.negativePrompt ?? prev.negativePrompt,
            width: loadedData.width ?? prev.width,
            height: loadedData.height ?? prev.height,
            steps: loadedData.steps ?? prev.steps,
            guidance: loadedData.guidance ?? prev.guidance,
            history: validHistory,
          }));
        }
      } catch (e) {
        console.error("Failed to load session from DB", e);
      } finally {
        setIsLoaded(true);
      }
    };

    initStorage();
  }, []);

  // --- SAVE: Persist to IndexedDB on change ---
  useEffect(() => {
    if (!isLoaded) return; // Don't save before initial load is complete

    const saveToStorage = async () => {
      // Don't save processing items to storage to avoid stuck states on reload
      const cleanHistory = state.history.filter(item => item.status !== 'processing');
      
      const { prompt, videoPrompt, negativePrompt, width, height, steps, guidance } = state;
      const dataToSave = { prompt, videoPrompt, negativePrompt, width, height, steps, guidance, history: cleanHistory };
      
      try {
        await saveStateToDB(dataToSave);
      } catch (e) {
        console.error("Failed to save state to DB", e);
      }
    };

    // Debounce save
    const timeout = setTimeout(saveToStorage, 1000);
    return () => clearTimeout(timeout);
  }, [state.prompt, state.videoPrompt, state.negativePrompt, state.width, state.height, state.steps, state.guidance, state.history, isLoaded]);


  // --- HYBRID GENERATION FLOW ---
  const handleHybridGeneration = async (posePrompt: string, cameraFxPrompt: string) => {
    if (state.inputImages.length === 0) {
      consoleLog("Error: No input images provided for hybrid generation.");
      return;
    }

    // Generate IDs upfront
    const imgId = crypto.randomUUID();
    let vidId: string | null = null;
    
    // Create preview URL from input image
    const initialPreviewUrl = state.inputImages.length > 0 ? URL.createObjectURL(state.inputImages[0]) : undefined;

    // 1. Setup State for Image Generation (Step 1)
    setState(prev => ({ 
      ...prev, 
      isGenerating: true, 
      prompt: posePrompt,
      videoPrompt: cameraFxPrompt, // Set the video prompt in the UI as well
      history: [...prev.history, {
        id: imgId,
        url: '', // Placeholder
        previewUrl: initialPreviewUrl,
        type: 'image',
        timestamp: Date.now(),
        prompt: posePrompt,
        width: state.width,
        height: state.height,
        status: 'processing'
      }]
    }));
    
    consoleLog("[Hybrid Flow] Step 1: Generating Image (Pose)...");
    
    let generatedImageUrl = "";
    let generatedImageBase64 = "";

    try {
      // --- STEP 1: IMAGE ---
      const image_b64s = await Promise.all(state.inputImages.map(fileToBase64));
      
      const imagePayload = {
        seed: state.seed,
        width: state.width,
        height: state.height,
        prompt: posePrompt,
        image_b64s: image_b64s,
        true_cfg_scale: state.guidance,
        negative_prompt: state.negativePrompt,
        num_inference_steps: state.steps
      };

      const imageResult = await invokeChute(imagePayload, consoleLog);

      if (imageResult.images && Array.isArray(imageResult.images) && imageResult.images.length > 0) {
        generatedImageUrl = imageResult.images[0];
      } else if (typeof imageResult.image === 'string') {
        generatedImageUrl = imageResult.image;
      } else if (Array.isArray(imageResult) && imageResult.length > 0 && imageResult[0].url) {
        generatedImageUrl = imageResult[0].url; 
      }

      if (!generatedImageUrl) {
        throw new Error("No image returned from Step 1.");
      }

      // Format for display
      if (!generatedImageUrl.startsWith('http') && !generatedImageUrl.startsWith('data:')) {
         generatedImageUrl = `data:image/png;base64,${generatedImageUrl}`;
      }
      
      // Update Step 1 to Success
      setState(prev => ({
          ...prev,
          history: prev.history.map(item => 
              item.id === imgId 
              ? { ...item, url: generatedImageUrl, status: 'success' } 
              : item
          )
      }));
      
      consoleLog("[Hybrid Flow] Step 1 Complete.");

      // Prepare Base64 for Step 2
      if (generatedImageUrl.startsWith("data:")) {
        generatedImageBase64 = generatedImageUrl.split(',')[1];
      } else {
         consoleLog("[Hybrid Flow] Fetching image data for Step 2...");
         const resp = await fetch(generatedImageUrl);
         const blob = await resp.blob();
         const reader = new FileReader();
         generatedImageBase64 = await new Promise((resolve) => {
             reader.onloadend = () => {
                 const res = reader.result as string;
                 resolve(res.split(',')[1]);
             }
             reader.readAsDataURL(blob);
         });
      }

      // --- STEP 2: VIDEO ---
      consoleLog("[Hybrid Flow] Step 2: Generating Video (Camera FX)...");
      
      vidId = crypto.randomUUID();
      setState(prev => ({
          ...prev,
          history: [...prev.history, {
              id: vidId!,
              url: '', 
              previewUrl: generatedImageUrl, // Use generated image as preview
              type: 'video',
              timestamp: Date.now(),
              prompt: cameraFxPrompt,
              status: 'processing'
          }]
      }));

      const videoPayload = {
        seed: state.seed,
        image: generatedImageBase64 as string,
        frames: 81,
        prompt: cameraFxPrompt,
        negative_prompt: VIDEO_NEGATIVE_PROMPT,
        guidance_scale_2: 1 
      };

      const videoResult = await invokeVideoChute(videoPayload, consoleLog);

      let resultVideo: string | null = null;
      if (videoResult.video) {
        resultVideo = videoResult.video;
      } else if (videoResult.url) {
        resultVideo = videoResult.url;
      } else if (videoResult.videos && videoResult.videos.length > 0) {
        resultVideo = videoResult.videos[0];
      }

      if (resultVideo) {
         if (!resultVideo.startsWith('http') && !resultVideo.startsWith('data:')) {
            resultVideo = `data:video/mp4;base64,${resultVideo}`;
         }

         setState(prev => ({
             ...prev,
             history: prev.history.map(item => 
                item.id === vidId 
                ? { ...item, url: resultVideo!, status: 'success' } 
                : item
             )
         }));
         consoleLog("[Hybrid Flow] All steps complete!");
      } else {
         throw new Error("Video generation failed (no data).");
      }

    } catch (error: any) {
      consoleLog(`[Hybrid Flow] Critical Error: ${error.message}`);
      // Mark failed items
      setState(prev => ({
        ...prev,
        history: prev.history.map(item => {
            if (item.id === imgId && item.status === 'processing') return { ...item, status: 'failed' };
            if (vidId && item.id === vidId && item.status === 'processing') return { ...item, status: 'failed' };
            return item;
        })
      }));
    } finally {
      setState(prev => ({ ...prev, isGenerating: false }));
    }
  };

  // --- MANUAL IMAGE GENERATION ---
  const handleGenerateImage = async (promptOverride?: string | React.MouseEvent) => {
    const activePrompt = typeof promptOverride === 'string' ? promptOverride : state.prompt;

    if (state.inputImages.length === 0) {
      consoleLog("Error: No input images provided.");
      return;
    }
    if (!activePrompt) {
      consoleLog("Error: Prompt is required.");
      return;
    }

    const imgId = crypto.randomUUID();
    const previewUrl = state.inputImages.length > 0 ? URL.createObjectURL(state.inputImages[0]) : undefined;

    setState(prev => ({ 
      ...prev, 
      isGenerating: true, 
      prompt: activePrompt,
      history: [...prev.history, {
        id: imgId,
        url: '', // Placeholder
        previewUrl,
        type: 'image',
        timestamp: Date.now(),
        prompt: activePrompt,
        width: state.width,
        height: state.height,
        status: 'processing'
      }]
    }));
    
    consoleLog("[Image] Preparing images...");

    try {
      const image_b64s = await Promise.all(state.inputImages.map(fileToBase64));
      
      const payload = {
        seed: state.seed,
        width: state.width,
        height: state.height,
        prompt: activePrompt,
        image_b64s: image_b64s,
        true_cfg_scale: state.guidance,
        negative_prompt: state.negativePrompt,
        num_inference_steps: state.steps
      };

      consoleLog("[Image] Sending to Chutes Qwen API...");
      const result = await invokeChute(payload, consoleLog);

      let resultImage: string | null = null;
      if (result.images && Array.isArray(result.images) && result.images.length > 0) {
        resultImage = result.images[0];
      } else if (typeof result.image === 'string') {
        resultImage = result.image;
      } else if (Array.isArray(result) && result.length > 0 && result[0].url) {
        resultImage = result[0].url; 
      }

      if (resultImage) {
        if (!resultImage.startsWith('http') && !resultImage.startsWith('data:')) {
           resultImage = `data:image/png;base64,${resultImage}`;
        }
        
        setState(prev => ({ 
          ...prev, 
          history: prev.history.map(item => 
            item.id === imgId 
            ? { ...item, url: resultImage!, status: 'success' } 
            : item
          )
        }));
        
        consoleLog("[Image] Generation complete!");
      } else {
        throw new Error("No image found in response data.");
      }

    } catch (error: any) {
      consoleLog(`[Image] Critical Error: ${error.message}`);
      setState(prev => ({
        ...prev,
        history: prev.history.map(item => 
          item.id === imgId 
          ? { ...item, status: 'failed' } 
          : item
        )
      }));
    } finally {
      setState(prev => ({ ...prev, isGenerating: false }));
    }
  };

  const handleRegenerate = (e: React.MouseEvent, item: HistoryItem) => {
    e.stopPropagation();
    
    if (item.type === 'image') {
        if (state.inputImages.length === 0) {
            alert("Please ensure you have Source Images uploaded in the sidebar to regenerate this image.");
            return;
        }
        // Reuse the prompt from the history item
        handleGenerateImage(item.prompt);
    } else if (item.type === 'video') {
        // Regenerate video
        handleRegenerateVideo(item);
    }
  };

  const handleRegenerateVideo = async (item: HistoryItem) => {
    if (!item.previewUrl) {
        alert("Cannot regenerate video: missing source image reference.");
        return;
    }

    const vidId = crypto.randomUUID();
    const motionPrompt = item.prompt; // Use the stored prompt from the video item

    // Optimistic Update
    setState(prev => ({
        ...prev,
        isGenerating: true,
        history: [...prev.history, {
            id: vidId,
            url: '',
            previewUrl: item.previewUrl,
            type: 'video',
            timestamp: Date.now(),
            prompt: motionPrompt,
            status: 'processing'
        }]
    }));

    consoleLog("[Regenerate Video] Starting...");

    try {
        let base64Image = "";

        if (item.previewUrl.startsWith("data:")) {
            base64Image = item.previewUrl.split(',')[1];
        } else {
            const resp = await fetch(item.previewUrl);
            const blob = await resp.blob();
            const reader = new FileReader();
            base64Image = await new Promise((resolve) => {
                reader.onloadend = () => {
                    const res = reader.result as string;
                    resolve(res.split(',')[1]);
                }
                reader.readAsDataURL(blob);
            });
        }

        const videoPayload = {
            seed: state.seed, // Use current seed settings (allowing random variation)
            image: base64Image,
            frames: 81,
            prompt: motionPrompt,
            negative_prompt: VIDEO_NEGATIVE_PROMPT,
            guidance_scale_2: 1
        };

        const videoResult = await invokeVideoChute(videoPayload, consoleLog);

        let resultVideo: string | null = null;
        if (videoResult.video) {
            resultVideo = videoResult.video;
        } else if (videoResult.url) {
            resultVideo = videoResult.url;
        } else if (videoResult.videos && videoResult.videos.length > 0) {
            resultVideo = videoResult.videos[0];
        }

        if (resultVideo) {
            if (!resultVideo.startsWith('http') && !resultVideo.startsWith('data:')) {
                resultVideo = `data:video/mp4;base64,${resultVideo}`;
            }

            setState(prev => ({
                ...prev,
                history: prev.history.map(hItem => 
                    hItem.id === vidId 
                    ? { ...hItem, url: resultVideo!, status: 'success' } 
                    : hItem
                )
            }));
            consoleLog("[Regenerate Video] Success!");
        } else {
            throw new Error("No video data returned.");
        }
    } catch (error: any) {
        consoleLog(`[Regenerate Video] Error: ${error.message}`);
        setState(prev => ({
            ...prev,
            history: prev.history.map(hItem => 
                hItem.id === vidId 
                ? { ...hItem, status: 'failed' } 
                : hItem
            )
        }));
    } finally {
        setState(prev => ({ ...prev, isGenerating: false }));
    }
  };

  const handleGenerateVideoFromResult = async (e: React.MouseEvent, item: HistoryItem) => {
    e.stopPropagation();
    
    // IMPORTANT: Use the specific Video Prompt from state, not the generic prompt
    const motionPrompt = state.videoPrompt; 
    
    if (!motionPrompt) {
        alert("Please enter a 'Video Motion Prompt' in the sidebar to describe the camera movement.");
        return;
    }

    const vidId = crypto.randomUUID();
    
    setState(prev => ({
        ...prev,
        isGenerating: true,
        history: [...prev.history, {
            id: vidId,
            url: '',
            previewUrl: item.url, 
            type: 'video',
            timestamp: Date.now(),
            prompt: motionPrompt,
            status: 'processing'
        }]
    }));

    consoleLog("[Result->Video] Preparing video generation...");

    try {
        let base64Image = "";
        if (item.url.startsWith("data:")) {
            base64Image = item.url.split(',')[1];
        } else {
            const resp = await fetch(item.url);
            const blob = await resp.blob();
            const reader = new FileReader();
            base64Image = await new Promise((resolve) => {
                reader.onloadend = () => {
                    const res = reader.result as string;
                    resolve(res.split(',')[1]);
                }
                reader.readAsDataURL(blob);
            });
        }

        const videoPayload = {
            seed: state.seed,
            image: base64Image,
            frames: 81,
            prompt: motionPrompt,
            negative_prompt: VIDEO_NEGATIVE_PROMPT,
            guidance_scale_2: 1
        };

        const videoResult = await invokeVideoChute(videoPayload, consoleLog);

        let resultVideo: string | null = null;
        if (videoResult.video) {
            resultVideo = videoResult.video;
        } else if (videoResult.url) {
            resultVideo = videoResult.url;
        } else if (videoResult.videos && videoResult.videos.length > 0) {
            resultVideo = videoResult.videos[0];
        }

        if (resultVideo) {
            if (!resultVideo.startsWith('http') && !resultVideo.startsWith('data:')) {
                resultVideo = `data:video/mp4;base64,${resultVideo}`;
            }

            setState(prev => ({
                ...prev,
                history: prev.history.map(hItem => 
                    hItem.id === vidId 
                    ? { ...hItem, url: resultVideo!, status: 'success' } 
                    : hItem
                )
            }));
            consoleLog("[Result->Video] Success!");
        } else {
            throw new Error("No video data returned.");
        }

    } catch (error: any) {
        consoleLog(`[Result->Video] Error: ${error.message}`);
        setState(prev => ({
            ...prev,
            history: prev.history.map(hItem => 
                hItem.id === vidId 
                ? { ...hItem, status: 'failed' } 
                : hItem
            )
        }));
    } finally {
        setState(prev => ({ ...prev, isGenerating: false }));
    }
  };

  const handleUseAsSource = async (e: React.MouseEvent, item: HistoryItem) => {
      e.stopPropagation();
      if (state.inputImages.length >= MAX_IMAGES) {
          alert(`Maximum source images (${MAX_IMAGES}) reached. Please remove one first to add this result.`);
          return;
      }

      try {
          const res = await fetch(item.url);
          const blob = await res.blob();
          const file = new File([blob], `generated-${item.id}.png`, { type: 'image/png' });

          setState(prev => ({
              ...prev,
              inputImages: [...prev.inputImages, file]
          }));
          consoleLog("Added result image to Source Images.");
      } catch (error) {
          console.error("Failed to add image to source", error);
          alert("Failed to add this image to sources.");
      }
  };

  const handleDownload = (url: string, type: 'image' | 'video') => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `qwen-${type}-${Date.now()}.${type === 'video' ? 'mp4' : 'png'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAllVideos = async () => {
    const videos = state.history.filter(item => item.type === 'video' && item.status === 'success');
    if (videos.length === 0) {
      alert("No videos available to download.");
      return;
    }

    setIsZipping(true);
    consoleLog("Preparing ZIP download...");

    try {
        const zip = new JSZip();
        
        await Promise.all(videos.map(async (video, index) => {
             const dateStr = new Date(video.timestamp).toISOString().replace(/[:.]/g, '-');
             const filename = `qwen_video_${index + 1}_${dateStr}.mp4`;
             try {
                const response = await fetch(video.url);
                const blob = await response.blob();
                zip.file(filename, blob);
             } catch (err) {
                console.error(`Failed to fetch video ${video.id}`, err);
             }
        }));

        const content = await zip.generateAsync({ type: "blob" });
        const zipUrl = URL.createObjectURL(content);

        const link = document.createElement('a');
        link.href = zipUrl;
        link.download = `qwen_all_videos_${Date.now()}.zip`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(zipUrl);
        
        consoleLog("ZIP download started successfully.");
    } catch (error) {
        console.error("Error creating ZIP:", error);
        consoleLog("Failed to create ZIP file.");
        alert("Failed to create ZIP file. See console for details.");
    } finally {
        setIsZipping(false);
    }
  };

  const performClearHistory = async () => {
    setState(prev => ({ ...prev, history: [] }));
    await clearStateFromDB();
    consoleLog("History cleared from DB.");
  };

  const requestDeleteItem = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setItemToDelete(id);
  };

  const performDeleteItem = () => {
    if (itemToDelete) {
      setState(prev => ({
        ...prev,
        history: prev.history.filter(item => item.id !== itemToDelete)
      }));
      setItemToDelete(null);
    }
  };

  const handlePresetSelect = (posePrompt: string, cameraFxPrompt: string) => {
      setShowPresetModal(false);
      handleHybridGeneration(posePrompt, cameraFxPrompt);
  };

  if (!isLoaded) {
      return (
          <div className="h-screen w-full bg-gray-950 flex flex-col items-center justify-center text-gray-500 gap-4">
              <Loader2 size={40} className="animate-spin text-indigo-500" />
              <p className="text-sm font-medium animate-pulse">Loading Studio Gallery...</p>
          </div>
      );
  }

  return (
    <div className="flex h-screen w-full bg-gray-950 text-gray-100 font-sans selection:bg-indigo-500/30 overflow-hidden">
      
      {/* Sidebar: Controls */}
      <aside className="w-[380px] flex-shrink-0 flex flex-col bg-gray-900 border-r border-gray-800 z-20">
        <div className="p-5 border-b border-gray-800 bg-gray-900/50 backdrop-blur">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-1.5 rounded-lg">
              <Aperture className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-lg font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
              Catwalk Studio One
            </h1>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent">
            <div>
              <ImageUploader 
                images={state.inputImages}
                onImagesChange={(files) => setState(prev => ({...prev, inputImages: files}))}
              />
            </div>

            <div className="space-y-4 pt-4 border-t border-gray-800">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                    <Wand2 size={12} /> Image Pose Prompt
                  </label>
                  <button 
                    onClick={() => setShowPresetModal(true)}
                    className="text-[10px] bg-gray-800 hover:bg-indigo-600 text-indigo-300 hover:text-white px-2 py-1 rounded transition-colors flex items-center gap-1 border border-indigo-500/30 hover:border-transparent"
                  >
                    <BookOpen size={10} /> Scene Presets
                  </button>
                </div>
                <textarea 
                  className="w-full bg-gray-800/50 border border-gray-700 rounded-lg p-3 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none h-24 resize-none placeholder-gray-600"
                  placeholder="Describe the pose and outfit..."
                  value={state.prompt}
                  onChange={(e) => setState(prev => ({...prev, prompt: e.target.value}))}
                />
              </div>

              {/* NEW: Video Prompt Field */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                    <Clapperboard size={12} /> Video Motion Prompt
                  </label>
                </div>
                <textarea 
                  className="w-full bg-gray-800/50 border border-gray-700 rounded-lg p-3 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none h-24 resize-none placeholder-gray-600"
                  placeholder="Describe camera movement (e.g., Slow tracking shot)..."
                  value={state.videoPrompt}
                  onChange={(e) => setState(prev => ({...prev, videoPrompt: e.target.value}))}
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Negative Prompt</label>
                <input 
                  type="text" 
                  className="w-full bg-gray-800/50 border border-gray-700 rounded-lg p-3 text-sm focus:ring-2 focus:ring-indigo-500 outline-none placeholder-gray-600"
                  placeholder="blurry, bad quality"
                  value={state.negativePrompt}
                  onChange={(e) => setState(prev => ({...prev, negativePrompt: e.target.value}))}
                />
              </div>

              <div className="space-y-4">
                 <div>
                    <div className="flex justify-between mb-1">
                      <label className="text-xs font-bold text-gray-400 uppercase">CFG Scale</label>
                      <span className="text-xs font-mono text-indigo-400">{state.guidance}</span>
                    </div>
                    <input 
                      type="range" 
                      min="1" max="10" step="0.5"
                      className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      value={state.guidance}
                      onChange={(e) => setState(prev => ({...prev, guidance: Number(e.target.value)}))}
                    />
                 </div>
                 <div>
                    <div className="flex justify-between mb-1">
                      <label className="text-xs font-bold text-gray-400 uppercase">Steps</label>
                      <span className="text-xs font-mono text-indigo-400">{state.steps}</span>
                    </div>
                    <input 
                      type="range" 
                      min="10" max="100" step="1"
                      className="w-full h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      value={state.steps}
                      onChange={(e) => setState(prev => ({...prev, steps: Number(e.target.value)}))}
                    />
                 </div>
              </div>

               <Input 
                  label="Seed (Optional)" 
                  type="number" 
                  placeholder="Random"
                  value={state.seed ?? ''}
                  onChange={(e) => setState(prev => ({...prev, seed: e.target.value ? Number(e.target.value) : null}))}
                />
            </div>
        </div>

        <div className="p-5 border-t border-gray-800 bg-gray-900">
          <Button 
            className="w-full py-3.5 text-base font-bold shadow-lg shadow-indigo-900/20" 
            onClick={handleGenerateImage} 
            disabled={state.inputImages.length === 0 || !state.prompt}
          >
            Generate Image Only
          </Button>
        </div>
      </aside>

      {/* Main Content - Full Screen Gallery */}
      <main className="flex-1 flex flex-col min-w-0 bg-gray-950 overflow-hidden">
        
        <div className="flex-1 overflow-y-auto bg-gray-950 p-6 scrollbar-thin scrollbar-thumb-gray-800">
           {/* Gallery Header */}
           <div className="flex items-center justify-between mb-6 sticky top-0 bg-gray-950/90 backdrop-blur z-20 py-2 border-b border-gray-900">
             <h2 className="text-xl font-bold text-white flex items-center gap-2">
               <Grid size={20} className="text-indigo-400" /> 
               Story Gallery 
               <span className="text-sm font-normal text-gray-500 ml-2">({state.history.length})</span>
             </h2>
             
             <div className="flex items-center gap-3">
                 {state.history.some(item => item.type === 'video' && item.status === 'success') && (
                    <button 
                        onClick={handleDownloadAllVideos} 
                        disabled={isZipping}
                        className={`text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 px-3 py-1.5 rounded hover:bg-indigo-900/20 transition-colors border border-indigo-500/20 ${isZipping ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                        {isZipping ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                        {isZipping ? "Zipping..." : "Download All Videos (ZIP)"}
                    </button>
                 )}

                 {state.history.length > 0 && (
                    <button 
                      onClick={() => setShowClearHistoryModal(true)} 
                      className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 px-3 py-1.5 rounded hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={14} /> Clear Gallery
                    </button>
                 )}
             </div>
           </div>

           {/* Empty State */}
           {state.history.length === 0 ? (
             <div className="h-[70vh] flex flex-col items-center justify-center text-gray-700 border-2 border-dashed border-gray-900 rounded-xl bg-gray-900/20">
               <History size={48} className="mb-4 opacity-50" />
               <p className="text-lg font-medium text-gray-500">No stories yet</p>
               <p className="text-sm text-gray-600">Generated images and videos will appear here</p>
             </div>
           ) : (
             /* Grid Layout */
             <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-6 pb-20">
               {state.history.slice().reverse().map((item) => (
                 <div 
                   key={item.id} 
                   className={`relative aspect-[9/16] bg-gray-900 rounded-xl overflow-hidden border border-gray-800 hover:border-indigo-500/50 transition-all group shadow-lg hover:shadow-indigo-900/10 flex flex-col`}
                 >
                    {/* Media Container */}
                    <div className="flex-1 relative bg-black w-full overflow-hidden flex items-center justify-center">
                        {item.status === 'processing' ? (
                           <div className="relative w-full h-full flex flex-col items-center justify-center">
                               {/* Preview Background */}
                               {item.previewUrl && (
                                   <div className="absolute inset-0 z-0">
                                       <img 
                                           src={item.previewUrl} 
                                           alt="preview" 
                                           className="w-full h-full object-cover opacity-30 blur-sm scale-110" 
                                       />
                                       <div className="absolute inset-0 bg-black/60" />
                                   </div>
                               )}

                               {/* Spinner Content */}
                               <div className="relative z-10 flex flex-col items-center justify-center gap-3 text-indigo-400 animate-pulse p-4 text-center">
                                  <Loader2 size={24} className="animate-spin" />
                                  <div className="space-y-1">
                                    <span className="text-xs font-bold uppercase tracking-wider block">Generating...</span>
                                    <span className="text-[10px] text-gray-300 block">{item.type === 'video' ? 'Applying Camera FX' : 'Creating Image'}</span>
                                  </div>
                               </div>
                           </div>
                        ) : item.status === 'failed' ? (
                           <div className="flex flex-col items-center justify-center gap-2 text-red-500/70 p-4 text-center">
                              <AlertCircle size={24} />
                              <span className="text-xs font-bold">Generation Failed</span>
                           </div>
                        ) : (
                          <>
                             {item.type === 'video' ? (
                                <>
                                    <video 
                                        src={item.url} 
                                        className="w-full h-full object-cover" 
                                        controls 
                                        playsInline 
                                        preload="metadata"
                                    />
                                    <div className="absolute top-3 left-3 bg-indigo-600 text-[10px] px-2 py-0.5 rounded text-white font-bold tracking-wider shadow-sm pointer-events-none z-10">VIDEO</div>
                                </>
                            ) : (
                                <img src={item.url} className="w-full h-full object-cover" loading="lazy" />
                            )}
                          </>
                        )}

                        {/* Actions (Floating Top Right) - Only show if successful */}
                        {item.status === 'success' || item.status === undefined ? (
                            <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                                {item.type === 'image' && (
                                    <>
                                        <button 
                                            onClick={(e) => handleRegenerate(e, item)}
                                            className="p-1.5 bg-black/60 hover:bg-green-600 text-white rounded-md backdrop-blur transition-colors"
                                            title="Regenerate Image (Uses current settings)"
                                        >
                                            <RefreshCw size={14} />
                                        </button>
                                        <button 
                                            onClick={(e) => handleGenerateVideoFromResult(e, item)}
                                            className="p-1.5 bg-black/60 hover:bg-indigo-600 text-white rounded-md backdrop-blur transition-colors"
                                            title="Generate Video (Uses 'Video Motion Prompt' from sidebar)"
                                        >
                                            <Film size={14} />
                                        </button>
                                        <button 
                                            onClick={(e) => handleUseAsSource(e, item)}
                                            className="p-1.5 bg-black/60 hover:bg-orange-600 text-white rounded-md backdrop-blur transition-colors"
                                            title="Use as Source Image"
                                        >
                                            <ArrowUpFromLine size={14} />
                                        </button>
                                        <div className="w-px h-4 bg-gray-500/50 mx-0.5 self-center"></div>
                                    </>
                                )}
                                {item.type === 'video' && (
                                    <>
                                        <button 
                                            onClick={(e) => handleRegenerate(e, item)}
                                            className="p-1.5 bg-black/60 hover:bg-green-600 text-white rounded-md backdrop-blur transition-colors"
                                            title="Regenerate Video (Retries with same settings)"
                                        >
                                            <RefreshCw size={14} />
                                        </button>
                                        <div className="w-px h-4 bg-gray-500/50 mx-0.5 self-center"></div>
                                    </>
                                )}
                                <button 
                                    onClick={(e) => { e.stopPropagation(); handleDownload(item.url, item.type); }}
                                    className="p-1.5 bg-black/60 hover:bg-blue-600 text-white rounded-md backdrop-blur transition-colors"
                                    title="Download"
                                >
                                    <Download size={14} />
                                </button>
                                <button 
                                    onClick={(e) => requestDeleteItem(item.id, e)}
                                    className="p-1.5 bg-black/60 hover:bg-red-600 text-white rounded-md backdrop-blur transition-colors"
                                    title="Delete"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ) : (
                            // Allow deleting failed/stuck items
                            <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 z-10">
                                <button 
                                    onClick={(e) => requestDeleteItem(item.id, e)}
                                    className="p-1.5 bg-black/60 hover:bg-red-600 text-white rounded-md backdrop-blur transition-colors"
                                    title="Delete"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        )}
                    </div>
                    
                    {/* Caption / Footer */}
                    <div className="h-14 px-3 py-2 bg-gray-900 border-t border-gray-800 flex flex-col justify-center">
                       <p className="text-[10px] text-gray-500 font-mono mb-0.5">{new Date(item.timestamp).toLocaleTimeString()}</p>
                       <p className="text-xs text-gray-300 line-clamp-1 font-medium" title={item.prompt}>{item.prompt}</p>
                    </div>
                 </div>
               ))}
             </div>
           )}
        </div>

      </main>

      <PresetModal 
        isOpen={showPresetModal} 
        onClose={() => setShowPresetModal(false)} 
        onSelect={handlePresetSelect} 
      />

      <ConfirmationModal
        isOpen={showClearHistoryModal}
        onClose={() => setShowClearHistoryModal(false)}
        onConfirm={performClearHistory}
        title="Clear All History?"
        message="This will permanently delete all generated images, videos, and history items. This action cannot be undone."
        confirmLabel="Yes, Clear All"
      />

      <ConfirmationModal
        isOpen={!!itemToDelete}
        onClose={() => setItemToDelete(null)}
        onConfirm={performDeleteItem}
        title="Delete Item?"
        message="This will permanently delete this generated item. This action cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
};

export default App;
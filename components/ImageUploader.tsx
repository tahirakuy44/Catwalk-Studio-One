import React, { useCallback } from 'react';
import { Upload, X, Image as ImageIcon } from 'lucide-react';
import { MAX_IMAGES } from '../constants';

interface ImageUploaderProps {
  images: File[];
  onImagesChange: (files: File[]) => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({ images, onImagesChange }) => {
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files) as File[];
      processFiles(newFiles);
      // Reset input value to allow selecting the same file again if it was removed
      e.target.value = '';
    }
  };

  const processFiles = (newFiles: File[]) => {
    const validFiles = newFiles.filter(file => file.type.startsWith('image/'));
    const combined = [...images, ...validFiles].slice(0, MAX_IMAGES);
    onImagesChange(combined);
  };

  const removeImage = (index: number) => {
    const newImages = [...images];
    newImages.splice(index, 1);
    onImagesChange(newImages);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Source Images ({images.length}/{MAX_IMAGES})</label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {images.map((file, idx) => (
          <div key={idx} className="relative aspect-[9/16] bg-gray-800 rounded-lg overflow-hidden border border-gray-700 group">
             <img 
               src={URL.createObjectURL(file)} 
               alt={`preview-${idx}`} 
               className="w-full h-full object-cover"
             />
             <button 
               onClick={() => removeImage(idx)}
               className="absolute top-1 right-1 bg-black/60 hover:bg-red-600 text-white p-1 rounded-full transition-colors opacity-0 group-hover:opacity-100"
             >
               <X size={12} />
             </button>
          </div>
        ))}
        
        {images.length < MAX_IMAGES && (
          <label className="flex flex-col items-center justify-center aspect-[9/16] border-2 border-dashed border-gray-700 rounded-lg cursor-pointer hover:border-indigo-500 hover:bg-gray-800/50 transition-all group bg-gray-900/50">
            <div className="flex flex-col items-center justify-center pt-2 pb-3 text-center px-2">
              <Upload className="w-6 h-6 mb-2 text-gray-500 group-hover:text-indigo-400" />
              <p className="text-[10px] text-gray-500 group-hover:text-gray-300">
                <span className="font-semibold">Add Image</span>
              </p>
            </div>
            <input type="file" className="hidden" multiple accept="image/*" onChange={handleFileChange} />
          </label>
        )}
      </div>
      
      {images.length === 0 && (
        <div className="text-[10px] text-yellow-500/80 bg-yellow-500/10 p-2 rounded border border-yellow-500/20">
          Upload at least 1 image to start editing.
        </div>
      )}
    </div>
  );
};
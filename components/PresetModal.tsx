import React, { useState } from 'react';
import { X, Film, Sparkles, MapPin, Layers } from 'lucide-react';

interface HybridPreset {
  title: string;
  description: string;
  posePrompt: string;
  cameraFxPrompt: string;
}

interface LocationCategory {
  name: string;
  options: string[];
}

const LOCATION_CATEGORIES: LocationCategory[] = [
  {
    name: "Natural Outdoor",
    options: [
      "Pantai pasir putih, ombak tenang, golden hour, langit cerah",
      "Taman bunga luas, pepohonan hijau, cahaya matahari lembut",
      "Puncak gunung berkabut, pemandangan epik, udara sejuk",
      "Hutan pinus rimbun, sinar matahari menembus celah pohon (godrays)",
      "Padang rumput savana luas, angin sepoi-sepoi, langit biru",
      "Danau tenang refleksi pegunungan, suasana natural",
      "Air terjun tropis, bebatuan alam, nuansa fresh",
      "Perkebunan teh hijau bertingkat, kabut tipis pagi"
    ]
  },
  {
    name: "Urban / Street",
    options: [
      "Jalanan kota sibuk, lampu neon city lights, suasana malam modern",
      "Rooftop gedung pencakar langit, latar belakang city skyline",
      "Area industrial, dinding beton ekspos, tekstur grunge estetik",
      "Stasiun subway modern, arsitektur simetris, pencahayaan cool tone",
      "Gang kota grafiti warna-warni, street vibe kuat",
      "Jembatan kota modern, garis perspektif dramatis",
      "Area parkir gedung bertingkat, industrial urban feel"
    ]
  },
  {
    name: "Interior / Architecture",
    options: [
      "Cafe estetik minimalis, interior kayu hangat, aroma kopi",
      "Lobby hotel mewah, lantai marmer, lampu gantung kristal",
      "Museum seni kontemporer, ruang putih luas, pencahayaan galeri",
      "Gedung kantor modern, dinding kaca reflektif, futuristik",
      "Perpustakaan klasik rak buku tinggi, nuansa intelektual",
      "Villa modern tropical, open space aesthetic",
      "Ballroom elegan interior klasik premium"
    ]
  },
  {
    name: "Studio",
    options: [
      "Studio foto background polos warna solid, pencahayaan profesional",
      "Set design abstrak, bentuk geometri, pencahayaan dramatis",
      "Cyclorama wall putih bersih, high key lighting, fashion look",
      "Backdrop tekstur kain artistik, editorial feel",
      "Studio cinematic lighting setup fashion portrait"
    ]
  },
  {
    name: "Conceptual",
    options: [
      "Bangunan arsitektur brutalist, beton masif, sudut tajam",
      "Lokasi artistik penuh warna, instalasi seni modern",
      "Ruang penuh cermin dan pantulan cahaya, efek prismatik",
      "Bangunan abandoned vintage, nuansa cinematic",
      "Theme set surreal futuristik fashion editorial"
    ]
  },
  {
    name: "Historical / Heritage",
    options: [
      "Kota tua bangunan kolonial klasik",
      "Candi atau situs sejarah batu alam",
      "Istana heritage interior klasik",
      "Benteng tua tekstur vintage"
    ]
  },
  {
    name: "Waterfront",
    options: [
      "Pelabuhan kapal layar aesthetic",
      "Marina yacht modern luxury feel",
      "Danau dermaga kayu cinematic",
      "Riverwalk urban waterfront"
    ]
  }
];
const SCENE_PRESETS: HybridPreset[] = [
  {
    title: "1. Casual Lean",
    description: "Relaxed leaning pose with handheld camera movement.",
    posePrompt: "Badan sedikit miring, satu kaki maju, tangan masuk saku atau rileks di samping, ekspresi santai natural.",
    cameraFxPrompt: "Slow handheld stabilization, slight natural sway, shallow depth of field ringan, soft natural lighting, subtle cinematic bokeh."
  },
  {
    title: "2. Confident Standing",
    description: "Strong standing pose with static, editorial camera.",
    posePrompt: "Berdiri tegak, bahu rileks, kedua kaki stabil, tangan bisa silang ringan atau satu tangan di pinggang.",
    cameraFxPrompt: "Static camera with micro stabilization, soft frontal lighting, minimal motion blur, clean focus sharpness, editorial clarity."
  },
  {
    title: "3. Walking Natural",
    description: "Walking motion with tracking gimbal shot.",
    posePrompt: "Langkah pelan ke depan, tangan bergerak natural mengikuti langkah, badan tetap tegak.",
    cameraFxPrompt: "Smooth tracking shot, gimbal stabilization, light motion blur follow movement, cinematic depth separation."
  },
  {
    title: "4. Relaxed Editorial",
    description: "Fashion stance with slow cinematic push-in.",
    posePrompt: "Satu kaki tumpu, satu kaki santai, bahu sedikit turun, tangan bebas natural.",
    cameraFxPrompt: "Slow push-in cinematic shot, controlled highlight bloom, shallow depth focus, editorial lighting softness."
  },
  {
    title: "5. Soft Fashion Turn",
    description: "Turning body with gentle orbit camera.",
    posePrompt: "Badan setengah menghadap kamera, kepala sedikit menoleh, tangan santai mengikuti arah badan.",
    cameraFxPrompt: "Gentle orbit camera motion, parallax effect ringan, soft lens flare halus, cinematic smooth focus shift."
  },
  {
    title: "6. Minimal Clean",
    description: "Straight pose with locked, stable framing.",
    posePrompt: "Berdiri lurus, tangan di samping, gesture minim, fokus ke outfit.",
    cameraFxPrompt: "Locked camera shot, ultra-stable framing, diffused soft light, high fabric detail sharpness, minimal visual noise."
  },
  {
    title: "7. Lifestyle Casual",
    description: "Casual stance with natural handheld realism.",
    posePrompt: "Berat badan di satu kaki, tangan bisa pegang aksesoris ringan atau santai di saku.",
    cameraFxPrompt: "Natural handheld realism, soft environmental lighting, subtle motion stabilization, lifestyle cinematic tone."
  },
  {
    title: "8. Active Motion",
    description: "Semi-walking/running with dynamic follow cam.",
    posePrompt: "Langkah ringan atau semi-jalan, badan condong sedikit ke depan, gesture natural.",
    cameraFxPrompt: "Dynamic follow cam, slight motion blur action, responsive stabilization, energetic cinematic tracking."
  },
  {
    title: "9. Seated Relaxed",
    description: "Sitting pose with medium static framing.",
    posePrompt: "Duduk santai, satu kaki maju sedikit, tangan bertumpu ringan atau santai di paha.",
    cameraFxPrompt: "Medium static framing, soft ambient lighting, shallow depth portrait style, calm cinematic exposure."
  },
  {
    title: "10. Elegant Fashion",
    description: "Refined pose with slow cinematic dolly-in.",
    posePrompt: "Postur tegak, gerakan halus, tangan lembut mengikuti siluet tubuh, kesan refined.",
    cameraFxPrompt: "Slow cinematic dolly-in, soft highlight bloom, refined lens compression, editorial luxury lighting tone."
  },
  {
    title: "11. Shoulder Overlook",
    description: "Looking back pose with slow orbit.",
    posePrompt: "Badan sedikit membelakangi kamera, kepala menoleh ke belakang, bahu rileks, ekspresi natural.",
    cameraFxPrompt: "Slow orbit camera ringan, shallow depth focus, soft highlight bloom, gentle parallax effect."
  },
  {
    title: "12. Relaxed Hands Forward",
    description: "Open posture with static medium framing.",
    posePrompt: "Berdiri santai, kedua tangan di depan badan atau pegang ringan aksesoris, postur terbuka.",
    cameraFxPrompt: "Static medium framing, soft frontal lighting, minimal stabilization movement, clean outfit detail emphasis."
  },
  {
    title: "13. Cross Step",
    description: "Crossing legs with lateral tracking shot.",
    posePrompt: "Satu kaki menyilang ke depan, badan sedikit condong, tangan santai mengikuti gerakan.",
    cameraFxPrompt: "Smooth tracking lateral shot, subtle motion blur, cinematic depth separation."
  },
  {
    title: "14. Light Head Tilt",
    description: "Soft expression with portrait style framing.",
    posePrompt: "Badan tegak, kepala sedikit miring, tangan rileks, ekspresi soft.",
    cameraFxPrompt: "Portrait style framing, soft diffused lighting, gentle focus falloff, stable camera hold."
  },
  {
    title: "15. Pocket Adjustment",
    description: "Hand in pocket with slow stabilized glide.",
    posePrompt: "Satu tangan di saku, tangan lain adjust pakaian ringan, badan natural stance.",
    cameraFxPrompt: "Slow push-in camera motion, stabilized glide, mild lens flare softness."
  },
  {
    title: "16. Side Profile",
    description: "Profile view with telephoto compression.",
    posePrompt: "Badan menghadap samping kamera, kepala sedikit ke depan, gesture minimal.",
    cameraFxPrompt: "Side tracking smooth shot, telephoto compression ringan, soft cinematic exposure."
  },
  {
    title: "17. Half Sitting Edge",
    description: "Leaning/Sitting with shallow depth portrait effect.",
    posePrompt: "Duduk setengah di kursi/meja, satu kaki tumpu, tangan santai.",
    cameraFxPrompt: "Medium static framing, soft ambient lighting, shallow depth portrait effect."
  },
  {
    title: "18. Natural Stretch",
    description: "Stretching with slow handheld stabilization.",
    posePrompt: "Stretch ringan (leher/bahu), gesture santai, badan tetap relaxed.",
    cameraFxPrompt: "Slow handheld stabilization, natural motion blur ringan, lifestyle cinematic tone."
  },
  {
    title: "19. Forward Lean",
    description: "Leaning forward with subtle dolly-in.",
    posePrompt: "Sedikit condong ke depan, tangan bisa di paha atau saku, ekspresi engaged.",
    cameraFxPrompt: "Subtle dolly-in shot, soft highlight bloom, stable cinematic framing."
  },
  {
    title: "20. Soft Walk Past",
    description: "Walking past camera with parallax motion.",
    posePrompt: "Model berjalan melewati kamera pelan, glance ringan ke kamera.",
    cameraFxPrompt: "Tracking follow cam, gentle parallax motion, light motion blur cinematic."
  }
];

interface PresetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (posePrompt: string, cameraFxPrompt: string) => void;
}

export const PresetModal: React.FC<PresetModalProps> = ({ isOpen, onClose, onSelect }) => {
  const [selectedLocation, setSelectedLocation] = useState<string>("");

  if (!isOpen) return null;

  const handlePresetSelect = (preset: HybridPreset) => {
    // Combine Pose + Location (Location after Pose)
    const finalPosePrompt = selectedLocation 
      ? `${preset.posePrompt}, (Latar belakang: ${selectedLocation})`
      : preset.posePrompt;

    onSelect(finalPosePrompt, preset.cameraFxPrompt);
    // Reset selection on close
    setSelectedLocation("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col h-[85vh] animate-in fade-in zoom-in duration-200">
        
        {/* Header */}
        <div className="p-4 border-b border-gray-800 bg-gray-900/50 flex items-center justify-between shrink-0">
           <h3 className="font-bold text-gray-100 flex items-center gap-2">
             <Film size={18} className="text-indigo-400"/> Scene Builder
           </h3>
           <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
             <X size={20} />
           </button>
        </div>
        
        <div className="flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-700">
          
          {/* Section 1: Location Selection */}
          <div className="p-4 border-b border-gray-800 bg-gray-900/30">
             <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <MapPin size={12} /> 1. Select Environment (Optional)
             </h4>
             <div className="space-y-4">
                {LOCATION_CATEGORIES.map((cat) => (
                    <div key={cat.name}>
                        <h5 className="text-[10px] text-indigo-400 font-bold mb-2 ml-1">{cat.name}</h5>
                        <div className="flex flex-wrap gap-2">
                            {cat.options.map((option, idx) => {
                                // Extract a short label for the button (first few words)
                                const shortLabel = option.split(',')[0]; 
                                const isSelected = selectedLocation === option;
                                return (
                                    <button
                                        key={idx}
                                        onClick={() => setSelectedLocation(isSelected ? "" : option)}
                                        className={`text-[11px] px-3 py-1.5 rounded-full border transition-all ${
                                            isSelected 
                                            ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-900/50" 
                                            : "bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700 hover:text-gray-200"
                                        }`}
                                        title={option}
                                    >
                                        {shortLabel}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
             </div>
             
             {/* Selected Location Preview */}
             {selectedLocation && (
                <div className="mt-3 p-2 bg-indigo-900/20 border border-indigo-500/20 rounded text-xs text-indigo-300 flex items-center gap-2">
                    <Sparkles size={12} />
                    Active Environment: <span className="font-medium text-white">{selectedLocation}</span>
                </div>
             )}
          </div>

          {/* Section 2: Pose Preset */}
          <div className="p-4">
             <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Layers size={12} /> 2. Select Pose & Motion Style
             </h4>
             <div className="grid grid-cols-1 gap-3">
                 {SCENE_PRESETS.map((preset, idx) => (
                  <button
                    key={idx}
                    onClick={() => handlePresetSelect(preset)}
                    className="w-full text-left bg-gray-800/50 hover:bg-gray-800 border border-gray-700 hover:border-indigo-500/50 rounded-lg p-3 transition-all group group-hover:shadow-lg"
                  >
                    <div className="flex items-start justify-between mb-1">
                      <h4 className="font-bold text-sm text-gray-200 group-hover:text-indigo-300 transition-colors">{preset.title}</h4>
                    </div>
                    <p className="text-xs text-gray-500 mb-2">{preset.description}</p>
                    
                    <div className="flex flex-col gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
                       <div className="flex items-start gap-2 text-[10px] text-gray-400 bg-gray-900/50 p-1 rounded border border-gray-800/50">
                          <span className="font-bold text-gray-500 w-10 shrink-0">POSE</span>
                          <span className="truncate">{preset.posePrompt}</span>
                       </div>
                       <div className="flex items-start gap-2 text-[10px] text-gray-400 bg-gray-900/50 p-1 rounded border border-gray-800/50">
                          <span className="font-bold text-gray-500 w-10 shrink-0">FX</span>
                          <span className="truncate">{preset.cameraFxPrompt}</span>
                       </div>
                    </div>
                  </button>
                ))}
             </div>
          </div>
        </div>

      </div>
    </div>
  );
};

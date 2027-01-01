import React, { useState } from 'react';
import { Download, FileAudio, Layers, Music, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { audioEngine } from '../../audio/AudioEngine';
import { triggerDownload } from '../../audio/AudioBufferRegistry';
import { MASTERING_PRESET_INFO } from '../../audio/mastering/MasteringEngine';

export const ExportModal: React.FC = () => {
  const open = useStudioStore((s) => s.showExportModal);
  const project = useStudioStore((s) => s.project);
  const setModal = useStudioStore((s) => s.setModal);
  const addToast = useStudioStore((s) => s.addToast);

  const [mode, setMode] = useState<'wav' | 'mp3' | 'stems'>('wav');
  const [bitDepth, setBitDepth] = useState<16 | 24>(16);
  const [mp3Bitrate, setMp3Bitrate] = useState<192 | 320>(320);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');

  if (!open) return null;

  const handleExport = async () => {
    setBusy(true);
    setProgress(5);
    setStatusLabel('Preparando motor offline...');
    try {
      const onProgress = (pct: number, label: string) => {
        setProgress(pct);
        setStatusLabel(label);
      };
      if (mode === 'stems') {
        const res = await audioEngine.exportStems({ bitDepth, onProgress });
        triggerDownload(res.data, res.filename, res.mimeType);
        addToast(`Stems exportados: ${res.filename}`, 'success');
      } else {
        const res = await audioEngine.exportMix({
          format: mode,
          bitDepth,
          mp3Bitrate,
          onProgress,
        });
        triggerDownload(res.data, res.filename, res.mimeType);
        addToast(`Exportado: ${res.filename}`, 'success');
      }
    } catch (err) {
      console.error(err);
      addToast('Error al renderizar la exportación', 'error');
      setStatusLabel('Ocurrió un error al renderizar.');
    } finally {
      setTimeout(() => {
        setBusy(false);
      }, 450);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => !busy && setModal('export', false)}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-[#1A1A1E] border border-[#32323C] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#2A2A30] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Download size={18} className="text-[#F12C18]" />
            <h2 className="text-base font-bold text-white">Exportar Proyecto</h2>
          </div>
          <button
            disabled={busy}
            onClick={() => setModal('export', false)}
            className="p-1.5 rounded-lg text-[#9A9AA6] hover:text-white hover:bg-[#2A2A32] disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'wav', title: 'WAV', desc: 'Sin pérdida', icon: <FileAudio size={20} /> },
                { id: 'mp3', title: 'MP3', desc: 'lamejs local', icon: <Music size={20} /> },
                { id: 'stems', title: 'Stems ZIP', desc: 'Por pista', icon: <Layers size={20} /> },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                disabled={busy}
                onClick={() => setMode(opt.id)}
                className={`p-3.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all ${
                  mode === opt.id
                    ? 'bg-[#F12C18]/18 border-[#F12C18] text-white'
                    : 'bg-[#222228] border-[#2E2E36] text-[#9A9AA6] hover:text-white hover:bg-[#292932]'
                }`}
              >
                {opt.icon}
                <span className="text-xs font-bold">{opt.title}</span>
                <span className="text-[10px] opacity-80">{opt.desc}</span>
              </button>
            ))}
          </div>

          <div className="bg-[#141418] border border-[#2A2A30] rounded-xl p-4 space-y-3">
            {mode !== 'mp3' ? (
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#C4C4CE]">Profundidad de bits (44.1 kHz)</span>
                <div className="flex gap-1.5">
                  {([16, 24] as const).map((bd) => (
                    <button
                      key={bd}
                      onClick={() => setBitDepth(bd)}
                      className={`px-3 py-1 rounded text-xs font-mono font-bold ${
                        bitDepth === bd
                          ? 'bg-[#F12C18] text-white'
                          : 'bg-[#26262F] text-[#9A9AA6]'
                      }`}
                    >
                      {bd}-bit
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#C4C4CE]">Calidad MP3</span>
                <div className="flex gap-1.5">
                  {([192, 320] as const).map((br) => (
                    <button
                      key={br}
                      onClick={() => setMp3Bitrate(br)}
                      className={`px-3 py-1 rounded text-xs font-mono font-bold ${
                        mp3Bitrate === br
                          ? 'bg-[#F12C18] text-white'
                          : 'bg-[#26262F] text-[#9A9AA6]'
                      }`}
                    >
                      {br} kbps
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="text-[11px] text-[#8E8E9A] flex justify-between border-t border-[#26262E] pt-2.5">
              <span>Masterización</span>
              <span className={project.mastering.enabled ? 'text-[#34D399] font-semibold' : ''}>
                {mode === 'stems'
                  ? 'No aplica a Stems individuales'
                  : project.mastering.enabled
                    ? `Incluida (${MASTERING_PRESET_INFO.find((p) => p.id === project.mastering.preset)?.name ?? project.mastering.preset})`
                    : 'Apagada'}
              </span>
            </div>
          </div>

          {busy && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] text-[#D8D8E2]">
                <span>{statusLabel}</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 bg-[#23232A] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F12C18] transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              disabled={busy}
              onClick={() => setModal('export', false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#26262F] hover:bg-[#32323E] text-[#D8D8E2]"
            >
              Cancelar
            </button>
            <button
              disabled={busy}
              onClick={handleExport}
              className="px-5 py-2 rounded-lg text-xs font-bold bg-[#F12C18] hover:bg-[#FF3E29] text-white disabled:opacity-60 flex items-center gap-1.5"
            >
              <Download size={13} />
              {busy ? 'Renderizando...' : `Descargar ${mode.toUpperCase()}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

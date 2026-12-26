import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already launched as an installed standalone app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Cài đặt ứng dụng về điện thoại"
        className={
          compact
            ? 'h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-medium text-[#f6e4c3] bg-[#6e3a16]/90 border border-[#d6a352]/40 hover:bg-[#82461b] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'w-full py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-medium bg-[#3b2111] text-[#f5dfb2] border border-[#d09a43]/40 hover:bg-[#4c2b17] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer'
        }
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{compact ? 'Cài' : 'Cài lên điện thoại'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{
            backgroundColor: 'rgba(14, 7, 3, 0.72)',
            backdropFilter: 'blur(4px)',
          }}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl p-5 animate-modal-in"
            style={{
              background: 'linear-gradient(165deg, #3c2113 0%, #26140a 100%)',
              border: '1px solid rgba(218, 174, 96, 0.5)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72)',
            }}
          >
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Đóng hướng dẫn"
              className="absolute top-3 right-3 w-8 h-8 rounded-lg flex items-center justify-center text-[#d2b487] hover:bg-[#4e2d1a] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <h3
              className="text-lg font-bold text-[#f8e4bc] pr-7"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Cài đặt Cờ Tướng về máy
            </h3>

            {isIOS ? (
              <div className="mt-3 space-y-2 text-sm text-[#e6cca0] leading-relaxed">
                <p>1. Mở trang này bằng <strong>Safari</strong> trên iPhone/iPad.</p>
                <p>2. Nhấn nút <strong>Chia sẻ</strong> (biểu tượng mũi tên lên).</p>
                <p>3. Chọn <strong>Thêm vào MH chính</strong> để cài đặt và chơi ngoại tuyến.</p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5 text-sm text-[#e6cca0] leading-relaxed">
                <div>
                  <p className="font-semibold text-[#f8e4bc]">Cách nhanh (Android Chrome):</p>
                  <p className="text-xs mt-1 text-[#dfc393]">
                    Nhấn menu <strong>⋮</strong> góc trên bên phải Chrome → chọn{' '}
                    <strong>Cài đặt ứng dụng</strong> / <strong>Thêm vào màn hình chính</strong>.
                    Sau khi cài, game mở toàn màn hình và chơi được ngoại tuyến như app thật.
                  </p>
                </div>
                <div className="pt-2 border-t border-[#c49858]/20">
                  <p className="font-semibold text-[#f8e4bc]">Đóng gói thành file .APK:</p>
                  <p className="text-xs mt-1 text-[#dfc393]">
                    Sau khi xuất bản (Publish) để có đường dẫn công khai, dán link vào{' '}
                    <strong>pwabuilder.com</strong> → chọn <strong>Package for stores</strong> →{' '}
                    <strong>Android</strong> để tải file APK đã đóng gói.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-lg text-sm font-semibold bg-[#a91c16] text-[#fff6dc] hover:bg-[#c0241d] transition-colors cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}

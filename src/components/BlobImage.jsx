import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';

export default function BlobImage({ blob, alt, className = '', onClick }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  if (!blob || !url) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-200 dark:bg-slate-800 text-slate-400 ${className}`}
      >
        <ImageOff className="w-5 h-5" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={className} onClick={onClick} loading="lazy" />;
}

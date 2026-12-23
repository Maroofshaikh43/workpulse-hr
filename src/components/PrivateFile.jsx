import { useEffect, useState } from "react";
import { getPrivateUrl } from "../utils/files";

export function PrivateImage({ supabase, bucket, value, alt, className }) {
  const [url, setUrl] = useState("");

  useEffect(() => {
    let active = true;
    setUrl("");
    getPrivateUrl(supabase, bucket, value)
      .then((nextUrl) => active && setUrl(nextUrl))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [supabase, bucket, value]);

  return url ? <img src={url} alt={alt} className={className} /> : null;
}

export function PrivateFileButton({ supabase, bucket, value, className = "ghost-button", children }) {
  const [failed, setFailed] = useState(false);

  const open = async () => {
    setFailed(false);
    // Open the tab during the click so the browser doesn't block it.
    const tab = window.open("", "_blank");
    try {
      const url = await getPrivateUrl(supabase, bucket, value);
      if (!url) throw new Error("File not found");
      if (tab) {
        tab.opener = null;
        tab.location = url;
      } else {
        window.location.assign(url);
      }
    } catch {
      tab?.close();
      setFailed(true);
    }
  };

  return (
    <button type="button" className={className} onClick={open}>
      {failed ? "Couldn't open. Try again" : children}
    </button>
  );
}

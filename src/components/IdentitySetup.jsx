import { useEffect, useRef, useState } from "react";
import { fileExtension, uploadPrivateFile } from "../utils/files";

export default function IdentitySetup({ supabase, profile, refreshProfile }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  useEffect(() => {
    if (cameraOpen && videoRef.current) videoRef.current.srcObject = streamRef.current;
  }, [cameraOpen]);

  const openCamera = async () => {
    setError("");
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      setCameraOpen(true);
    } catch (cameraError) {
      setError(`Camera access failed: ${cameraError.message}`);
    }
  };

  const save = async (bucket, column, file, name) => {
    setSaving(column);
    setError("");
    try {
      const path = `${profile.company_id}/${profile.id}/${name}-${Date.now()}.${fileExtension(file)}`;
      await uploadPrivateFile(supabase, bucket, path, file);
      const { error: updateError } = await supabase.from("users").update({ [column]: path }).eq("id", profile.id);
      if (updateError) throw updateError;
      await refreshProfile();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving("");
    }
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
    stopCamera();
    if (blob) await save("profile-photos", "profile_photo_url", new File([blob], "profile.jpg", { type: "image/jpeg" }), "profile");
  };

  if (profile.profile_photo_url && profile.id_proof_url) return null;

  return (
    <div className="panel">
      <div className="section-header">
        <h2>Finish setting up</h2>
        <p>These files are private. Only you and your HR team can open them.</p>
      </div>
      {!!error && <div className="alert error">{error}</div>}
      <div className="grid-two responsive">
        {!profile.profile_photo_url ? (
          <div className="mini-card stack">
            <strong>Face photo</strong>
            <p>Check-in compares your selfie with this photo. HR can reset it if you need to retake it.</p>
            {cameraOpen ? (
              <>
                <video ref={videoRef} autoPlay playsInline muted className="camera-view" />
                <div className="row-end">
                  <button type="button" className="ghost-button" onClick={stopCamera}>
                    Cancel
                  </button>
                  <button type="button" className="primary-button" onClick={capture}>
                    Save this photo
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="primary-button" onClick={openCamera} disabled={!!saving}>
                {saving === "profile_photo_url" ? "Saving..." : "Open camera"}
              </button>
            )}
          </div>
        ) : null}
        {!profile.id_proof_url ? (
          <label className="mini-card stack">
            <strong>Photo ID (optional)</strong>
            <input
              type="file"
              accept="image/*,.pdf"
              disabled={!!saving}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) save("id-proofs", "id_proof_url", file, "id-proof");
              }}
            />
            {saving === "id_proof_url" ? <span>Saving...</span> : null}
          </label>
        ) : null}
      </div>
    </div>
  );
}

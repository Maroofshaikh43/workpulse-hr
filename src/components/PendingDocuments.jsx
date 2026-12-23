import { useState } from "react";
import { fileExtension, uploadPrivateFile } from "../utils/files";

export default function PendingDocuments({ supabase, companyId, userId }) {
  const [type, setType] = useState("business_registration");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setStatus("Uploading...");
    try {
      const path = `${companyId}/${type}-${Date.now()}.${fileExtension(file)}`;
      await uploadPrivateFile(supabase, "company-verification", path, file);
      const { error: insertError } = await supabase
        .from("company_verification_documents")
        .insert({ company_id: companyId, document_type: type, file_url: path, uploaded_by: userId });
      if (insertError) throw insertError;
      setStatus(`${file.name} uploaded. You can add another.`);
    } catch (uploadError) {
      setStatus("");
      setError(uploadError.message);
    }
  };

  return (
    <div className="stack" style={{ textAlign: "left", marginBottom: 24 }}>
      <label>
        Add a company document
        <select value={type} onChange={(event) => setType(event.target.value)}>
          <option value="business_registration">Business registration</option>
          <option value="gst_certificate">GST certificate</option>
        </select>
      </label>
      <input type="file" accept="image/*,.pdf" aria-label="Company document" onChange={upload} />
      {status ? <p>{status}</p> : null}
      {error ? <div className="alert error">{error}</div> : null}
    </div>
  );
}

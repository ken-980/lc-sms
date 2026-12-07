/**
 * @file SignatureSettingsPage.tsx
 * @description Page for users to upload, preview, and manage their official digital signature.
 */

import React, { useState } from "react";
import { Upload, PenTool } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/toast/Notify";
import { apiRequest } from "@/lib/api";

export const SignatureSettingsPage: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      notify.warning({
        title: "No File",
        description: "Please select a signature image file (PNG/JPEG).",
      });
      return;
    }

    const formData = new FormData();
    formData.append("signature", selectedFile);

    setIsUploading(true);
    try {
      await apiRequest({
        url: "/api/v1/auth/signature",
        method: "POST",
        data: formData,
        headers: { "Content-Type": "multipart/form-data" },
      });
      notify.success({
        title: "Signature Updated",
        description: "Your official signature has been saved successfully.",
      });
    } catch {
      notify.error({
        title: "Upload Failed",
        description: "Could not upload signature image.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Official Signature Settings
        </h1>
        <p className="text-xs text-muted-foreground mt-1">
          Upload a scanned signature written with a black pen on clean white
          paper. This image will appear on official store vouchers and
          requisitions.
        </p>
      </div>

      <div className="bg-card border border-border rounded-md p-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <PenTool className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Digital Signature Spec
            </h3>
            <p className="text-xs text-muted-foreground">
              PNG or JPEG format, transparent or solid white background.
            </p>
          </div>
        </div>

        <div className="border-2 border-dashed border-border rounded-md p-8 text-center space-y-4">
          {previewUrl ? (
            <div className="space-y-3">
              <div className="h-32 bg-white border border-border rounded-md flex items-center justify-center p-4 mx-auto max-w-xs">
                <img
                  src={previewUrl}
                  alt="Signature Preview"
                  className="max-h-full object-contain"
                />
              </div>
              <p className="text-xs text-muted-foreground">Signature Preview</p>
            </div>
          ) : (
            <div className="space-y-2">
              <Upload className="h-8 w-8 text-muted-foreground mx-auto" />
              <p className="text-xs text-muted-foreground">
                Drag and drop your signature image here, or click to browse
              </p>
            </div>
          )}

          <input
            type="file"
            accept="image/png,image/jpeg"
            onChange={handleFileChange}
            className="block mx-auto text-xs text-muted-foreground"
          />
        </div>

        <div className="flex justify-end gap-3">
          <Button
            onClick={handleUpload}
            disabled={!selectedFile || isUploading}
            className="rounded-md bg-primary text-primary-foreground"
          >
            {isUploading ? "Uploading..." : "Save Signature"}
          </Button>
        </div>
      </div>
    </div>
  );
};

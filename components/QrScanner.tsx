"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, QrIcon, RefreshIcon, ScanIcon } from "@/components/Icons";
import { Button, Modal } from "@/components/ui";

type ScannerStatus = "starting" | "scanning" | "error";

export function QrScanner({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const detectedRef = useRef(onDetected);
  const [status, setStatus] = useState<ScannerStatus>("starting");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    detectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open) return;

    const video = videoRef.current;
    let cancelled = false;
    let lastDecode = 0;

    async function start() {
      setStatus("starting");
      setError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("error");
        setError(
          "This browser does not expose a camera API. Enter the pass code manually instead.",
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (!video) return;

        video.srcObject = stream;
        await video.play();

        const { default: jsQR } = await import("jsqr");
        if (cancelled) return;

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) {
          setStatus("error");
          setError("Canvas decoding is unavailable in this browser.");
          return;
        }

        setStatus("scanning");

        const scan = (now: number) => {
          if (cancelled) return;

          if (now - lastDecode > 110 && video.readyState === video.HAVE_ENOUGH_DATA) {
            lastDecode = now;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;

            if (canvas.width && canvas.height) {
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              const pixels = context.getImageData(
                0,
                0,
                canvas.width,
                canvas.height,
              );
              const code = jsQR(pixels.data, pixels.width, pixels.height, {
                inversionAttempts: "dontInvert",
              });

              if (code?.data) {
                stream.getTracks().forEach((track) => track.stop());
                detectedRef.current(code.data);
                return;
              }
            }
          }

          frameRef.current = requestAnimationFrame(scan);
        };

        frameRef.current = requestAnimationFrame(scan);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        const name = err instanceof DOMException ? err.name : "";
        setError(
          name === "NotAllowedError"
            ? "Camera access was blocked. Allow camera permission in the browser, then retry."
            : name === "NotFoundError"
              ? "No camera was found on this device. Use manual pass-code entry."
              : "The camera could not start. Use a pass code or retry in a supported browser.",
        );
      }
    }

    void start();

    return () => {
      cancelled = true;
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (video) video.srcObject = null;
    };
  }, [open, attempt]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan access pass"
      eyebrow="QR check-in"
      description="Hold the participant's QR pass inside the frame. The camera never leaves this browser."
      footer={
        <>
          <Button tone="ghost" onClick={onClose}>
            Cancel
          </Button>
          {status === "error" ? (
            <Button onClick={() => setAttempt((value) => value + 1)}>
              <RefreshIcon size={15} />
              Retry camera
            </Button>
          ) : (
            <span className="inline-flex items-center gap-2 self-center text-[0.64rem] text-[#708275]">
              <ScanIcon size={14} className="text-[var(--neon)]" />
              Scanning locally
            </span>
          )}
        </>
      }
    >
      <div className="scanner-stage">
        <video
          ref={videoRef}
          className="scanner-video"
          muted
          playsInline
          aria-label="Live camera preview for QR scanning"
        />

        {status === "scanning" ? (
          <div className="scanner-overlay">
            <div className="scanner-reticle">
              <span className="scan-beam" />
              <span className="scan-corner left-2 top-2 border-l-2 border-t-2" />
              <span className="scan-corner right-2 top-2 border-r-2 border-t-2" />
              <span className="scan-corner bottom-2 left-2 border-b-2 border-l-2" />
              <span className="scan-corner bottom-2 right-2 border-b-2 border-r-2" />
            </div>
          </div>
        ) : null}

        {status !== "scanning" ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div className="max-w-xs">
              <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-[rgba(200,255,61,0.2)] bg-[rgba(200,255,61,0.06)] text-[var(--neon)]">
                {status === "error" ? <CameraIcon size={22} /> : <QrIcon size={22} className="animate-pulse" />}
              </span>
              <p className="text-[0.82rem] font-medium text-[#dfeadf]">
                {status === "error" ? "Camera unavailable" : "Starting camera..."}
              </p>
              <p className="mt-1.5 text-[0.7rem] leading-relaxed text-[#849688]">
                {status === "error"
                  ? error
                  : "If the browser asks for permission, choose Allow."}
              </p>
            </div>
          </div>
        ) : null}
      </div>

      <p className="mt-3 text-center text-[0.64rem] leading-relaxed text-[#697b6d]">
        Camera scanning requires localhost or HTTPS. Manual code entry always works.
      </p>
    </Modal>
  );
}

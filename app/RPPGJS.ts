// This file is the rewritten logic class: RPPGJS.ts
// It is NOT a React component.
import type React from 'react';
import {CameraPictureOptions, CameraView} from "expo-camera";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

// Type interfaces (unchanged from your file)
interface DetectionData {
    bpm?: number | string;
    brightness_level?: string;
    distance_level?: string;
    emotion?: string;
    frame_with_no_face_counter?: number;
    neck_tilt?: string;
    shoulder_tilt?: string;
    hrv_sdnn?: number;
    hrv_rmssd?: number;
    sbp?: string | number;
    dbp?: string | number;
    map_bp?: string | number;
    sleepiness?: number | string;
    tiredness?: number | string;
}

interface MLResponse {
    bpm?: number | string;
    emotion?: string | null;
    shoulder_tilt?: string | null;
    neck_tilt?: string | null;
    timestamp?: number;
    hrv_sdnn?: number;
    hrv_rmssd?: number;
    sleepiness?: number | string;
    tiredness?: number | string;
    sbp?: string | number;
    dbp?: string | number;
    map_bp?: string | number;
    brightness_level?: string;
    distance_level?: string;
    frame_with_no_face_counter?: number;
    alertness_score?: number;
    alertness_status?: string;
}
interface MessageData {
    message: string;
}

export class RPPGJS {
    private rppgURL: string | null = null;
    // REPLACED: videoElId is gone. We now use a ref to the Camera component.
    private cameraRef: React.RefObject<CameraView> | null = null;
    private ws: WebSocket | null = null;
    private frameInterval: ReturnType<typeof setInterval> | null = null;
    private pingInterval: ReturnType<typeof setInterval> | null = null;

    // Callbacks
    private onDataReceived:
        | ((data: DetectionData | MessageData | MLResponse) => void)
        | null = null;
    private onMaskReceived: ((base64Uri: string) => void) | null = null; // ADDED: For mask overlay
    private onConnectionChanged: ((status: string) => void) | null = null;

    private authToken: string | null = null;
    private targetFps: number = 30;
    private frameCount: number = 0;
    private isConnected: boolean = false;
    private shouldReconnect: boolean = false;
    // ... (all other private fields like isReconnecting, reconnectAttempts, etc. remain the same)
    private isReconnecting: boolean = false;
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    private reconnectAttempts: number = 0;
    private maxReconnectDelay: number = 30000;
    private connectTimeout: ReturnType<typeof setTimeout> | null = null;
    private connectingPromise: Promise<void> | null = null;

    // REPLACED: initialize now takes a cameraRef and an onMaskReceived callback
    async initialize(
        rppgURL: string,
        cameraRef: React.RefObject<any>,
        onDataReceived: (data: DetectionData | MessageData | MLResponse) => void,
        onMaskReceived: (base64Uri: string) => void, // ADDED
        onConnectionChanged: (status: string) => void
    ) {
        this.rppgURL = rppgURL;
        this.cameraRef = cameraRef;
        this.onDataReceived = onDataReceived;
        this.onMaskReceived = onMaskReceived; // ADDED
        this.onConnectionChanged = onConnectionChanged;

        // REPLACED: localStorage with AsyncStorage
        this.authToken = (await AsyncStorage.getItem("token")) || "";

        // Session ID logic (getOrCreateSessionId) needs to be async now
        // this.sessionId = await this.getOrCreateSessionId();
    }

    /*
    // REPLACED: localStorage with AsyncStorage (must be async)
    private async getOrCreateSessionId(): Promise<string> {
      try {
        const KEY = "vitalsign_rppg_session_id";
        let id = await AsyncStorage.getItem(KEY);
        if (!id) {
          id = this.generateSessionId(); // generateSessionId is unchanged
          await AsyncStorage.setItem(KEY, id);
        }
        return id as string;
      } catch (e) {
        return this.generateSessionId();
      }
    }
    */

    // connectWebSocket logic is >95% the same, as WebSocket API exists in React Native.
    // No changes were needed here.
    private async connectWebSocket(): Promise<void> {
        // ... (This entire function from your file can be pasted here, it's compatible)
        // ... (pasting a shortened version for brevity)
        if (this.connectingPromise) return this.connectingPromise;

        this.connectingPromise = new Promise(async (resolve, reject) => {
            if (!this.rppgURL) {
                return reject(new Error("RPPG URL not set"));
            }

            // ... (rest of the WebSocket logic is fine)
            const wsUrl = new URL(this.rppgURL);
            wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
            wsUrl.pathname = "/ws";
            if (!this.authToken) {
                this.authToken = (await AsyncStorage.getItem("token")) || "";
            }
            if (this.authToken) {
                wsUrl.searchParams.set("token", this.authToken);
            }
            // ... (full ws.onopen, onmessage, onclose, onerror logic from your file)

            // Make sure this.ws is assigned:
            this.ws = new WebSocket(wsUrl.toString());

            this.ws.onopen = () => {
                console.log("WebSocket connected");
                this.isConnected = true;
                this.isReconnecting = false;
                this.reconnectAttempts = 0;
                // ... (rest of onopen)
                resolve();
                this.connectingPromise = null;
            };

            this.ws.onmessage = (event) => {
                this.handleWebSocketMessage(event);
            };

            this.ws.onclose = (event) => {
                console.log("WebSocket disconnected:", event.code, event.reason);
                this.isConnected = false;
                // ... (rest of onclose)
            };

            this.ws.onerror = (error) => {
                console.error("WebSocket error:", error);
                // ... (rest of onerror)
                reject(error);
                this.connectingPromise = null;
            };

        });
        return this.connectingPromise;
    }

    // REWRITTEN: handleWebSocketMessage
    private async handleWebSocketMessage(event: MessageEvent) {
        const processText = (text: string) => {
            const trimmed = typeof text === "string" ? text.trim() : text;

            // REMOVED: data: URI check for mask (it's handled by type: "mask")

            let message: any = null;
            try {
                message = JSON.parse(trimmed);
            } catch (e) {
                if (this.onDataReceived) {
                    this.onDataReceived({ message: trimmed });
                }
                return;
            }

            if (message && typeof message === "object") {
                switch (message.type) {
                    case "rppg_data":
                        if (this.onDataReceived && message.data) {
                            console.log("RPPG Data:", message.data);
                            this.onDataReceived(message.data);
                        }
                        break;
                    case "mask":
                        // MODIFIED: Use the new onMaskReceived callback
                        if (message.frame && this.onMaskReceived) {
                            // message.frame is the base64 string "data:image/..."
                            this.onMaskReceived(message.frame);
                        }
                        break;
                    case "error":
                        console.error("Server error:", message.message);
                        break;
                    default:
                        console.log("Unknown message type:", message.type);
                }
            }
        };

        // ... (rest of data processing logic (Blob, ArrayBuffer) is fine)
        // ... (pasting for completeness)
        try {
            const data = event.data;
            if (typeof data === "string") {
                processText(data);
                return;
            }
            if (typeof Blob !== "undefined" && data instanceof Blob) {
                const text = await data.text();
                processText(text);
                return;
            }
            if (data instanceof ArrayBuffer) {
                const decoded = new TextDecoder().decode(new Uint8Array(data));
                processText(decoded);
                return;
            }
            processText(String(data));
        } catch (error) {
            console.error("Error handling WebSocket message:", error);
        }
    }

    // DELETED: getUserMedia(). This is handled by the <Camera> component.

    // REWRITTEN: startFrameCapture
    private startFrameCapture() {
        if (!this.cameraRef) {
            console.warn("Camera ref not initialized");
            return;
        }

        const options: CameraPictureOptions = {
            quality: 0.8, // Matches your original 0.8 JPEG quality
            base64: true,
            skipProcessing: true, // For performance
        };

        this.frameInterval = setInterval(async () => {
            if (!this.isConnected || !this.cameraRef?.current) {
                return;
            }

            try {
                // This is the native equivalent of drawing video to canvas and getting base64
                const photo = await this.cameraRef.current.takePictureAsync(options);

                if (photo.base64) {
                    // sendFrame just needs the base64 string, not the "data:..." prefix
                    this.sendFrame(photo.base64);
                    this.frameCount++;
                }
            } catch (error) {
                console.error("Error taking picture:", error);
            }
        }, 1000 / this.targetFps);
    }

    // MODIFIED: sendFrame
    private sendFrame(frameData: string) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            // Your original code sent the "data:..." prefix.
            // The rewritten startFrameCapture sends *only* base64.
            // We re-add the prefix here to match the server's expected format.
            const message = {
                type: "frame",
                frame: `data:image/jpeg;base64,${frameData}`,
            };

            try {
                this.ws.send(JSON.stringify(message));
            } catch (error) {
                // ... (error handling is unchanged)
            }
        }
    }

    // startPingInterval is unchanged.
    private startPingInterval() {
        // Send ping requests to get processed data
        this.pingInterval = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                const message = {
                    type: "ping",
                };
                this.ws.send(JSON.stringify(message));
            }
        }, 500); // Ping every 500ms to match server expectations
    }
    // DELETED: displayMaskFrame(). This is now handled by the React component via a callback.
    // DELETED: ensureOverlayElements(). This is just JSX in the component file.

    // REWRITTEN: startRppgSession
    async startRppgSession() {
        try {
            if (this.onConnectionChanged) {
                this.onConnectionChanged("Connecting...");
            }

            this.shouldReconnect = true;

            // DELETED: getUserMedia and videoElement.srcObject
            // The <Camera> component must already be rendered and permissions granted.

            // Connect to WebSocket
            await this.connectWebSocket();

            // Start frame capture and ping intervals
            this.startFrameCapture();
            this.startPingInterval(); // This was in your original file

            if (this.onConnectionChanged) {
                this.onConnectionChanged("Connected and streaming");
            }
        } catch (error) {
            console.error("Error starting RPPG session:", error);
            if (this.onConnectionChanged) {
                this.onConnectionChanged("Error: " + (error as Error).message);
            }
            throw error;
        }
    }

    // REWRITTEN: stop
    stop() {
        console.log("Stopping RPPG WebSocket connection...");
        this.shouldReconnect = false;
        // ... (clearing intervals, closing WebSocket is all unchanged)
        if (this.frameInterval) {
            clearInterval(this.frameInterval);
            this.frameInterval = null;
        }
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
        if (this.ws) {
            // ... (ws.close() logic)
            this.ws.close();
            this.ws = null;
        }

        // DELETED: localStream logic
        // DELETED: videoElement logic
        // DELETED: overlay canvas removal logic

        this.isConnected = false;
        if (this.onConnectionChanged) {
            this.onConnectionChanged("Stopped");
        }
    }

    // DELETED: captureFrame(). The new startFrameCapture is its replacement.
    // getStats() and setTargetFps() are unchanged.
    // scheduleReconnect() and attemptReconnect() are unchanged.
    getStats(): { frameCount: number; isConnected: boolean; targetFps: number } {
        return {
            frameCount: this.frameCount,
            isConnected: this.isConnected,
            targetFps: this.targetFps,
        };
    }

    setTargetFps(fps: number) {
        this.targetFps = fps;
        // Restart frame capture if already running
        if (this.frameInterval) {
            clearInterval(this.frameInterval);
            this.startFrameCapture();
        }
    }
    private scheduleReconnect() {
        if (!this.shouldReconnect) return;
        if (this.isReconnecting) {
            console.log("Already reconnecting, skipping schedule");
            return;
        }
        // exponential backoff: min(2^attempt * 1000, maxReconnectDelay)
        const delay = Math.min(
            Math.pow(2, this.reconnectAttempts) * 1000,
            this.maxReconnectDelay
        );
        console.log(
            `Scheduling reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`
        );
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout as any);
        }
        this.reconnectTimeout = setTimeout(() => this.attemptReconnect(), delay);
        this.isReconnecting = true;
        this.reconnectAttempts++;
    }
    private async attemptReconnect() {
        if (!this.shouldReconnect) {
            this.isReconnecting = false;
            return;
        }
        if (
            this.isReconnecting &&
            this.ws &&
            this.ws.readyState === WebSocket.OPEN
        ) {
            // Already reconnected by other path
            this.isReconnecting = false;
            return;
        }
        try {
            console.log("Attempting WebSocket reconnect...");
            await this.connectWebSocket();
            this.isReconnecting = false;
            // restart ping and frame capture if not running
            if (!this.frameInterval) {
                this.startFrameCapture();
            }
            if (!this.pingInterval) {
                this.startPingInterval();
            }
        } catch (error) {
            // Clear any pending connect timeout and connecting promise
            if (this.connectTimeout) {
                clearTimeout(this.connectTimeout as any);
                this.connectTimeout = null;
            }
            if (this.connectingPromise) {
                // there's no direct way to reject an external Promise here, but clearing
                // the reference prevents later resolves/rejects from being considered current
                this.connectingPromise = null;
            }
            console.warn("Reconnect attempt failed:", error);
            // schedule the next attempt
            this.scheduleReconnect();
        }
    }
}
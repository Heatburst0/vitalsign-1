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

    // ✅ FIX: Use the correct, specific type instead of 'any'
    private cameraRef: React.RefObject<CameraView> | null = null;
    private ws: WebSocket | null = null;

    // ✅ FIX: Replaced 'frameInterval' with a boolean flag
    private isStreaming: boolean = false;

    private pingInterval: ReturnType<typeof setInterval> | null = null;

    // Callbacks
    private onDataReceived:
        | ((data: DetectionData | MessageData | MLResponse) => void)
        | null = null;
    private onMaskReceived: ((base64Uri: string) => void) | null = null;
    private onConnectionChanged: ((status: string) => void) | null = null;

    // ... (other properties are unchanged)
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


    async initialize(
        rppgURL: string,
        // ✅ FIX: Use the correct, specific type instead of 'any'
        cameraRef: React.RefObject<CameraView>,
        onDataReceived: (data: DetectionData | MessageData | MLResponse) => void,
        onMaskReceived: (base64Uri: string) => void,
        onConnectionChanged: (status: string) => void
    ) {
        this.rppgURL = rppgURL;
        this.cameraRef = cameraRef;
        this.onDataReceived = onDataReceived;
        this.onMaskReceived = onMaskReceived;
        this.onConnectionChanged = onConnectionChanged;
        this.authToken = (await AsyncStorage.getItem("token")) || "";
    }

    // ... (connectWebSocket is unchanged)
    private async connectWebSocket(): Promise<void> {
        if (this.connectingPromise) return this.connectingPromise;
        this.connectingPromise = new Promise(async (resolve, reject) => {
            if (!this.rppgURL) {
                return reject(new Error("RPPG URL not set"));
            }
            const wsUrl = new URL(this.rppgURL);
            wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
            wsUrl.pathname = "/ws";
            if (!this.authToken) {
                this.authToken = (await AsyncStorage.getItem("token")) || "";
            }
            if (this.authToken) {
                wsUrl.searchParams.set("token", this.authToken);
            }
            this.ws = new WebSocket(wsUrl.toString());
            this.ws.onopen = () => {
                console.log("WebSocket connected");
                this.isConnected = true;
                this.isReconnecting = false;
                this.reconnectAttempts = 0;
                resolve();
                this.connectingPromise = null;
            };
            this.ws.onmessage = (event) => {
                this.handleWebSocketMessage(event);
            };
            this.ws.onclose = (event) => {
                console.log("WebSocket disconnected:", event.code, event.reason);
                this.isConnected = false;
                if (this.shouldReconnect) {
                    this.scheduleReconnect();
                }
            };
            this.ws.onerror = (error) => {
                console.error("WebSocket error:", error);
                reject(error);
                this.connectingPromise = null;
                if (this.shouldReconnect) {
                    this.scheduleReconnect();
                }
            };
        });
        return this.connectingPromise;
    }

    // ... (handleWebSocketMessage is unchanged)
    private async handleWebSocketMessage(event: MessageEvent) {
        const processText = (text: string) => {
            const trimmed = typeof text === "string" ? text.trim() : text;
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
                        if (message.frame && this.onMaskReceived) {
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

    // ✅ FIX: Replaced the old 'startFrameCapture' with this new "smart loop"
    private startFrameCapture() {
        if (!this.cameraRef) {
            console.warn("Camera ref not initialized");
            return;
        }
        this.isStreaming = true;
        this.frameLoop(); // Start the loop
    }

    private async frameLoop() {
        const options: CameraPictureOptions = {
            quality: 0.8,
            base64: true,
            skipProcessing: true,
        };

        // This 'while' loop replaces 'setInterval'
        while (this.isStreaming) {
            // Check for connection and ref *inside* the loop
            if (!this.isConnected || !this.cameraRef?.current) {
                // If we're not ready, wait a bit before checking again
                await new Promise(r => setTimeout(r, 100));
                continue; // Skip to the next loop iteration
            }

            try {
                // 1. Await the picture. The loop pauses here until it's done.
                const photo = await this.cameraRef.current.takePictureAsync(options);

                // 2. Send the frame (if we got one)
                if (photo.base64) {
                    this.sendFrame(photo.base64);
                    this.frameCount++;
                }

                // 3. Wait 33ms (for 30fps) *before* looping again.
                await new Promise(r => setTimeout(r, 1000 / this.targetFps));

            } catch (error) {
                // This will still catch errors, but it won't be a flood
                console.error("Error in frameLoop:", error);
                // If it fails, wait a bit before retrying
                await new Promise(r => setTimeout(r, 100));
            }
        }
    }

    // ... (sendFrame is unchanged)
    private sendFrame(frameData: string) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            const message = {
                type: "frame",
                frame: `data:image/jpeg;base64,${frameData}`,
            };
            try {
                this.ws.send(JSON.stringify(message));
            } catch (error) {
                console.error("Error sending frame:", error);
            }
        }
    }

    // ... (startPingInterval is unchanged)
    private startPingInterval() {
        this.pingInterval = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                const message = {
                    type: "ping",
                };
                this.ws.send(JSON.stringify(message));
            }
        }, 500);
    }

    // ... (startRppgSession is unchanged)
    async startRppgSession() {
        try {
            if (this.onConnectionChanged) {
                this.onConnectionChanged("Connecting...");
            }
            this.shouldReconnect = true;
            await this.connectWebSocket();
            this.startFrameCapture();
            this.startPingInterval();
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

    stop() {
        console.log("Stopping RPPG WebSocket connection...");
        this.shouldReconnect = false;

        // ✅ FIX: Clear the flag instead of the interval
        this.isStreaming = false;

        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }

        this.isConnected = false;
        if (this.onConnectionChanged) {
            this.onConnectionChanged("Stopped");
        }
    }

    // ... (rest of the file is unchanged)
    getStats(): { frameCount: number; isConnected: boolean; targetFps: number } {
        return {
            frameCount: this.frameCount,
            isConnected: this.isConnected,
            targetFps: this.targetFps,
        };
    }

    setTargetFps(fps: number) {
        this.targetFps = fps;
        // No need to restart interval, the loop will just pick up the new value
    }

    private scheduleReconnect() {
        if (!this.shouldReconnect) return;
        if (this.isReconnecting) {
            return;
        }
        const delay = Math.min(
            Math.pow(2, this.reconnectAttempts) * 1000,
            this.maxReconnectDelay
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
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.isReconnecting = false;
            return;
        }
        try {
            await this.connectWebSocket();
            this.isReconnecting = false;

            // ✅ FIX: Check if streaming is already running
            if (!this.isStreaming) {
                this.startFrameCapture();
            }
            if (!this.pingInterval) {
                this.startPingInterval();
            }
        } catch (error) {
            if (this.connectTimeout) {
                clearTimeout(this.connectTimeout as any);
                this.connectTimeout = null;
            }
            this.connectingPromise = null;
            console.warn("Reconnect attempt failed:", error);
            this.scheduleReconnect();
        }
    }
}
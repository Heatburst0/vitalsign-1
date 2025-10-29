import React, { useRef, useEffect, useState } from "react";
import { View, Text, Image, StyleSheet, Button } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";   // ✅ FIXED
import { RPPGJS } from "./RPPGJS";
import Constants from "expo-constants";

const RPPG_URL = Constants.expoConfig?.extra?.rppgUrl || "ws://localhost:8080";

interface RppgComponentProps {
    rppgURL: string;
    setRppgData: (data: any) => void;
}

export default function RppgTestComponent({
                                              rppgURL,
                                              setRppgData,
                                          }: RppgComponentProps) {
    const rppgRef = useRef<RPPGJS | null>(null);
    const cameraRef = useRef<CameraView>(null); // ✅ FIXED TYPE

    const [permission, requestPermission] = useCameraPermissions(); // ✅ FIXED
    const [maskImageUri, setMaskImageUri] = useState<string | null>(null);

    useEffect(() => {
        if (!permission?.granted) {
            requestPermission();
            return;
        }

        rppgRef.current = new RPPGJS();

        const handleDataReceived = (data: any) => {
            if (data) setRppgData(data);
        };

        const handleMaskReceived = (base64Uri: string) => {
            setMaskImageUri(base64Uri);
        };

        const handleConnectionChanged = (status: string) => {
            console.log("Connection status changed:", status);
        };

        if (cameraRef.current) {
            rppgRef.current.initialize(
                rppgURL || RPPG_URL,
                cameraRef,
                handleDataReceived,
                handleMaskReceived,
                handleConnectionChanged
            );

            rppgRef.current.startRppgSession();
        }

        return () => rppgRef.current?.stop();
    }, [permission?.granted, rppgURL, setRppgData]);

    if (!permission) return <View />;

    if (!permission.granted) {
        return (
            <View className="flex-1 items-center justify-center bg-black">
                <Text className="text-white text-center p-4">
                    We need your permission to show the camera
                </Text>
                <Button onPress={requestPermission} title="Grant Permission" />
            </View>
        );
    }

    return (
        <View className="relative w-full h-full flex items-center justify-center">
            <CameraView
                ref={cameraRef}
                facing="front"     // ✅ replaces CameraType.front
                style={StyleSheet.absoluteFill}
                className="scale-x-[-1]"
            />

            {maskImageUri && (
                <Image
                    source={{ uri: maskImageUri }}
                    style={StyleSheet.absoluteFill}
                    className="scale-x-[-1]"
                    resizeMode="stretch"
                />
            )}
        </View>
    );
}

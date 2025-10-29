import React, { useState } from "react";
// Import components from react-native
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants"; // <-- Uncommented this
import RppgTestComponent from "./RppgTestComponent"; // <-- Importing the real component

const Page = () => {
    const [rppgdata, setRppgData] = useState<{
        bpm: number | null;
        emotion: string | null;
        shoulder_tilt: number | null;
        neck_tilt: number | null;
    } | null>(null);

    // Use the Expo constants to get the URL
    const rppgURL = "https://rppg-api.vitalsign.ai/";

    return (
        <SafeAreaView className="flex-1 bg-gray-100 items-center justify-center p-4">
            <View className="flex flex-col items-center w-full gap-6">

                {/* 'div' becomes 'View'. */}
                <View className="w-full max-w-[600px] bg-black rounded-xl overflow-hidden">
                    {/* REPLACED: The placeholder is gone.
            We are now calling the real RppgTestComponent and passing the
            React Native-compatible rppgURL prop.
          */}
                    <RppgTestComponent
                        rppgURL={rppgURL}
                        setRppgData={setRppgData}
                    />
                </View>

                {/* Data display card (unchanged) */}
                <View
                    className="w-full max-w-[350px] p-6 bg-white rounded-2xl
          shadow-lg shadow-black/10
          flex flex-col gap-4 text-left text-black/60 text-sm md:text-md lg:text-lg"
                >
                    {/* 'div' and 'span' become 'Text'. Text MUST be nested. */}
                    <Text className=" font-bold ">
                        BPM:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.bpm ?? "No data"}
                        </Text>
                    </Text>

                    <Text className=" font-bold ">
                        Emotion:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.emotion ?? "No data"}
                        </Text>
                    </Text>

                    <Text className=" font-bold ">
                        Shoulder Tilt:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.shoulder_tilt?.toFixed(2) ?? "No data"}
                        </Text>
                    </Text>

                    <Text className=" font-bold ">
                        Neck Tilt:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.neck_tilt?.toFixed(2) ?? "No data"}
                            References:
                            - [1] Original `page.tsx` file provided by the user.

                        </Text>
                    </Text>
                </View>
            </View>
        </SafeAreaView>
    );
};

export default Page;
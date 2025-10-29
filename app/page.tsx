import React, { useState } from "react";
// Import components from react-native
import { View, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import RppgTestComponent from "./RppgTestComponent";

const Page = () => {
    const [rppgdata, setRppgData] = useState<{
        bpm: number | null;
        emotion: string | null;
        shoulder_tilt: number | string | null; // ✅ FIX: Updated type
        neck_tilt: number | string | null;     // ✅ FIX: Updated type
    } | null>(null);

    // Use the Expo constants to get the URL
    const rppgURL = "https://rppg-api.vitalsign.ai/";

    return (
        <SafeAreaView className="flex-1 bg-gray-100 items-center justify-center p-4">
            <View className="flex flex-col items-center w-full gap-6">
                {/* 'div' becomes 'View'. */}
                {/* ✅ FIX: Added h-96 for visibility, as we discussed */}
                <View className="w-full max-w-[600px] h-96 bg-black rounded-xl overflow-hidden">
                    <RppgTestComponent
                        rppgURL={rppgURL}
                        setRppgData={setRppgData}
                    />
                </View>

                {/* Data display card */}
                <View
                    className="w-full max-w-[350px] p-6 bg-white rounded-2xl
          shadow-lg shadow-black/10
          flex flex-col gap-4 text-left text-black/60 text-sm md:text-md lg:text-lg"
                >
                    {/* 'div' and 'span' become 'Text'. Text MUST be nested. */}
                    <Text className="text-xl font-bold ">
                        BPM:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.bpm ?? "No data"}
                        </Text>
                    </Text>

                    <Text className="text-xl font-bold ">
                        Emotion:{" "}
                        <Text className="font-normal text-gray-400">
                            {rppgdata?.emotion ?? "No data"}
                        </Text>
                    </Text>

                    <Text className="text-xl font-bold ">
                        Shoulder Tilt:{" "}
                        <Text className="font-normal text-gray-400">
                            {/* ✅ FIX: Applied the same logic as Neck Tilt */}
                            {typeof rppgdata?.shoulder_tilt === 'number'
                                ? rppgdata.shoulder_tilt.toFixed(2)
                                : (rppgdata?.shoulder_tilt ?? "No data")}
                        </Text>
                    </Text>

                    <Text className=" font-bold ">
                        Neck Tilt:{" "}
                        <Text className="font-normal text-gray-400">
                            {/* Your correct fix is here */}
                            {typeof rppgdata?.neck_tilt === 'number'
                                ? rppgdata.neck_tilt.toFixed(2)
                                : (rppgdata?.neck_tilt ?? "No data")}
                        </Text>
                    </Text>
                </View>
            </View>
        </SafeAreaView>
    );
};

export default Page;
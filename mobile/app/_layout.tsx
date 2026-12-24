import { View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AppThemeProvider, useAppTheme } from "@/lib/theme";
import { MobileAuthProvider } from "@/lib/auth";

function RootNavigator() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar style={colors.isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          animation: "slide_from_right",
          animationDuration: 160,
          gestureEnabled: true,
          fullScreenGestureEnabled: true,
          navigationBarColor: colors.bg,
        }}
      >
        <Stack.Screen
          name="(tabs)"
          options={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
        />
        <Stack.Screen
          name="post/[id]"
          options={{
            title: "Article",
            headerBackTitle: "Back",
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
        <Stack.Screen
          name="edit/[id]"
          options={{
            title: "Edit",
            headerBackTitle: "Back",
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
        <Stack.Screen
          name="user/[uid]"
          options={{
            title: "Author",
            headerBackTitle: "Back",
            contentStyle: { backgroundColor: colors.bg },
          }}
        />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <MobileAuthProvider>
        <RootNavigator />
      </MobileAuthProvider>
    </AppThemeProvider>
  );
}

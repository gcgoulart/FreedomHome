import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.freedomhome.app",
  appName: "FreedomHome",
  webDir: "dist",
  android: {
    backgroundColor: "#182138",
    allowMixedContent: false
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_icon_config_sample",
      iconColor: "#EB9438"
    }
  }
};

export default config;

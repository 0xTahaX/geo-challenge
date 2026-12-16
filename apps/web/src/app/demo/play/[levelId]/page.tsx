import { PlayLevelScreen } from "@/ui/play-level-screen";
import { FictionalDemoProvider } from "../../../fictional-demo-provider";

export default function FictionalDemoLevelRoute() {
  return (
    <FictionalDemoProvider>
      <PlayLevelScreen />
    </FictionalDemoProvider>
  );
}

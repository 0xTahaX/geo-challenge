import { PracticeMapScreen } from "@/ui/practice-map-screen";
import { FictionalDemoProvider } from "../fictional-demo-provider";

export default function PracticeMapRoute() {
  return (
    <FictionalDemoProvider>
      <PracticeMapScreen />
    </FictionalDemoProvider>
  );
}

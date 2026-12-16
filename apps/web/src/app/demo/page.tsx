import { HomePage } from "@/ui/auth-pages";
import { FictionalDemoProvider } from "../fictional-demo-provider";

export default function FictionalDemoRoute() {
  return (
    <FictionalDemoProvider>
      <HomePage />
    </FictionalDemoProvider>
  );
}

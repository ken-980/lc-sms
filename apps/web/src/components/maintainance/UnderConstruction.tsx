import { DotLottieReact } from "@lottiefiles/dotlottie-react";
import animationData from "../../assets/underConstructonData.json";

export default function UnderConstruction({ width = 300, height = 300 }) {
  return (
    <div style={{ width, height, margin: "0 auto" }}>
      <DotLottieReact data={JSON.stringify(animationData)} loop autoplay />
    </div>
  );
}

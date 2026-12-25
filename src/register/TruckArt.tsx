import Svg, { Path, Rect, Circle } from "react-native-svg";
export function TruckArt() {
  return (
    <Svg
      style={{ position: "absolute", right: 1, bottom: 0 }}
      width="46%"
      height={110}
      viewBox="0 0 180 120"
    >
      <Path
        fill="#ffffff35"
        d="M0 108V75h11V60h14v13h8V43h19v38h15V59h17v20h42V43h15v15h10V30h23v62h6v16M5 30q2-9 12-7a13 13 0 0 1 25-2q10-1 10 9M112 25q2-7 10-5a11 11 0 0 1 21-3q11 0 11 8"
      />
      <Path
        d="M0 108h180M4 80h17M11 87h10M16 95h5"
        stroke="#99c5ff"
        strokeWidth="2"
      />
      <Rect x="27" y="37" width="86" height="59" rx="6" fill="white" />
      <Path
        d="M70 45Q54 63 54 73a16 16 0 0 0 32 0Q86 63 70 45"
        fill="#135bda"
      />
      <Path
        d="M56 73q6-8 16-3t12-2Q80 81 70 76T56 73M116 54h22q4 0 7 6l11 20v17h-40"
        fill="#88efdc"
      />
      <Path d="M122 60h15l11 19h-26" fill="#113e76" />
      <Rect x="25" y="93" width="135" height="8" rx="3" fill="#132e60" />
      {[49, 135].map((x) => (
        <Circle
          key={x}
          cx={x}
          cy={99}
          r={8}
          stroke="#102c58"
          strokeWidth={6}
          fill="#e7f5ff"
        />
      ))}
    </Svg>
  );
}

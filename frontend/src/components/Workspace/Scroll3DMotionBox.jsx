import { useRef } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useSpring,
} from "framer-motion";

/**
 * Scroll3DMotionBox
 * Scroll-driven 3D motion container with safe bounded pitch and isolated
 * stacking so tall cards (e.g., multi-article feeds, financial tables) never
 * clip into negative-Z behind the WebGL background canvas.
 */
export default function Scroll3DMotionBox({
  children,
  className = "",
  style = {},
}) {
  const containerRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 95,
    damping: 24,
    restDelta: 0.001,
  });

  // Gentle bounded 3D pitch & float that stays cleanly in front of the scene
  const rotateX = useTransform(
    smoothProgress,
    [0, 0.25, 0.5, 0.75, 1],
    [2.5, 0.8, 0, -0.8, -2.5]
  );

  const translateY = useTransform(
    smoothProgress,
    [0, 0.3, 0.5, 0.7, 1],
    [16, 4, 0, -4, -14]
  );

  const scale = useTransform(
    smoothProgress,
    [0, 0.25, 0.5, 0.75, 1],
    [0.985, 0.995, 1.0, 0.995, 0.985]
  );

  const opacity = useTransform(
    smoothProgress,
    [0, 0.12, 0.88, 1],
    [0.9, 1, 1, 0.92]
  );

  // Holographic Specular Light Sweep
  const sheenX = useTransform(
    smoothProgress,
    [0, 1],
    ["-120%", "180%"]
  );

  const dynamicBoxShadow = useTransform(
    smoothProgress,
    [0, 0.5, 1],
    [
      "0 10px 30px rgba(0, 0, 0, 0.55), 0 0 12px rgba(0, 255, 135, 0.05)",
      "0 20px 50px rgba(0, 0, 0, 0.72), 0 0 26px rgba(0, 255, 135, 0.16), 0 0 2px rgba(0, 229, 255, 0.3)",
      "0 10px 30px rgba(0, 0, 0, 0.55), 0 0 12px rgba(0, 229, 255, 0.05)",
    ]
  );

  return (
    <div
      ref={containerRef}
      className={`scroll-3d-motion-wrapper ${className}`}
      style={{
        perspective: "1200px",
        perspectiveOrigin: "50% 50%",
        position: "relative",
        zIndex: 5,
        pointerEvents: "auto",
      }}
    >
      <motion.div
        style={{
          rotateX,
          y: translateY,
          scale,
          opacity,
          boxShadow: dynamicBoxShadow,
          willChange: "transform, opacity, box-shadow",
          position: "relative",
          borderRadius: "16px",
          pointerEvents: "auto",
          ...style,
        }}
      >
        {/* Holographic Specular Glint Sweep (Pointer Events Disabled) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "16px",
            pointerEvents: "none",
            overflow: "hidden",
            zIndex: 1,
          }}
        >
          <motion.div
            style={{
              position: "absolute",
              top: "-50%",
              left: sheenX,
              width: "60%",
              height: "200%",
              background:
                "linear-gradient(115deg, transparent 20%, rgba(0, 255, 135, 0.1) 48%, rgba(0, 229, 255, 0.14) 52%, transparent 80%)",
              transform: "rotate(25deg)",
              pointerEvents: "none",
            }}
          />
        </div>

        {/* Interactive Card Content Container */}
        <div
          style={{
            position: "relative",
            zIndex: 10,
            pointerEvents: "auto",
          }}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}

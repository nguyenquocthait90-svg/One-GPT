import React from "react";

const ONE_GPT_ICON_SRC = "/assets/aistudio/one_gpt_app_icon_12ad12a2.png";

interface OneLogoProps {
  size?: number;
  isThinking?: boolean;
  mood?: "happy" | "thinking" | "excited" | "wink";
  className?: string;
}

/** Official One GPT app icon used across sidebar, modals, and chat messages */
export const MinionMascot: React.FC<OneLogoProps> = ({
  size = 34,
  isThinking = false,
  className = "",
}) => {
  return (
    <img
      src={ONE_GPT_ICON_SRC}
      alt="One GPT"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none ${
        isThinking ? "animate-one-float" : ""
      } ${className}`}
    />
  );
};

export const MinionWelcomeHero: React.FC = () => {
  return (
    <div className="relative mx-auto flex flex-col items-center">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <img
          src={ONE_GPT_ICON_SRC}
          alt="One GPT"
          width={96}
          height={96}
          draggable={false}
          className="h-24 w-24 object-contain drop-shadow-[0_12px_24px_rgba(37,99,235,0.22)] select-none"
        />
      </div>
    </div>
  );
};

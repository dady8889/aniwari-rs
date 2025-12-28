import { Check } from "lucide-react";

export const ConfirmNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <button
      className="cursor-pointer p-5 text-primary-foreground bg-accent-foreground rounded-e-full"
      onClick={onClick}
    >
      <Check size={32} />
    </button>
  );
};

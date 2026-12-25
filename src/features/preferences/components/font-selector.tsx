import {
  useEffect,
  useId,
  useRef,
  useState,
  type FC,
  type CSSProperties,
} from "react";
import { CheckIcon, CaretDownIcon } from "@phosphor-icons/react";
import {
  RadioGroup,
  RadioGroupRow,
  RadioGroupRowIndicator,
} from "@/components/ui/radio-group";
import { READER_FONTS } from "../constants/reader-fonts";
import type { ReaderFontId } from "@/types/preferences.types";

interface FontSelectorProps {
  value: ReaderFontId;
  onChange: (value: ReaderFontId) => void;
  /** Reflected in the preview so it matches how the reader will actually render. */
  fontScale?: number;
  lineHeight?: number;
  paragraphSpacing?: number;
  /** Show the pangram/alphabet preview card. Default true. */
  showPreview?: boolean;
  /**
   * Start showing only the current typeface; clicking it reveals the full
   * list. Stays revealed for the rest of this mount (resets only when the
   * component unmounts, e.g. navigating away from Settings). Default false.
   */
  collapsible?: boolean;
}

const PREVIEW_PANGRAM = "A quick brown fox jumps over the lazy dog.";
const PREVIEW_ALPHABET = "ABCDEFGHIJKLM…abcdefghijklm…1234567890";

const PREVIEW_BASE_SIZE_LG = 20; // px, matches --text-reading-lg
const PREVIEW_BASE_SIZE_MD = 17; // px, matches --text-reading-md

export const FontSelector: FC<FontSelectorProps> = ({
  value,
  onChange,
  fontScale = 1,
  lineHeight = 1.6,
  paragraphSpacing = 8,
  showPreview = true,
  collapsible = false,
}) => {
  const [expanded, setExpanded] = useState(!collapsible);
  const labelId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  // Opening the list removes the button that had focus.
  useEffect(() => {
    if (!collapsible || !expanded) return;
    listRef.current
      ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      ?.focus();
  }, [collapsible, expanded]);

  const selected =
    READER_FONTS.find((font) => font.id === value) ?? READER_FONTS[0];

  const pangramStyle: CSSProperties = {
    fontFamily: selected.cssFontFamily,
    fontSize: `${PREVIEW_BASE_SIZE_LG * fontScale}px`,
    lineHeight,
    marginBottom: `${paragraphSpacing}px`,
  };

  const alphabetStyle: CSSProperties = {
    fontFamily: selected.cssFontFamily,
    fontSize: `${PREVIEW_BASE_SIZE_MD * fontScale}px`,
    lineHeight,
  };

  return (
    <div className="flex flex-col gap-2 w-full">
      <span id={labelId} className="metadata">
        Select Typeface
      </span>

      {collapsible && !expanded ? (
        <button
          type="button"
          aria-expanded={false}
          aria-describedby={labelId}
          onClick={() => setExpanded(true)}
          className="flex items-center justify-between rounded-sm bg-card px-4 py-4 text-left"
        >
          <span
            className="text-ui text-foreground"
            style={{ fontFamily: selected.cssFontFamily }}
          >
            {selected.label}
          </span>
          <CaretDownIcon
            className="size-4 text-muted-foreground"
            weight="light"
          />
        </button>
      ) : (
        <RadioGroup
          ref={listRef}
          aria-labelledby={labelId}
          value={value}
          onValueChange={(next) => onChange(next as ReaderFontId)}
          className="flex flex-col rounded-sm bg-card overflow-hidden"
        >
          {READER_FONTS.map((font, index) => (
            <RadioGroupRow
              key={font.id}
              value={font.id}
              className={
                index !== READER_FONTS.length - 1
                  ? "border-b border-border/40"
                  : ""
              }
            >
              <span
                className="text-ui text-foreground"
                style={{ fontFamily: font.cssFontFamily }}
              >
                {font.label}
              </span>
              <RadioGroupRowIndicator>
                <CheckIcon className="size-4 text-selected" weight="bold" />
              </RadioGroupRowIndicator>
            </RadioGroupRow>
          ))}
        </RadioGroup>
      )}

      {showPreview && (
        <div className="flex flex-col gap-2 pt-4 w-full">
          <span className="metadata">Preview</span>
          <div className="flex flex-col rounded-sm bg-surface-high p-8">
            <p className="text-foreground" style={pangramStyle}>
              {PREVIEW_PANGRAM}
            </p>
            <p className="text-muted-foreground" style={alphabetStyle}>
              {PREVIEW_ALPHABET}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

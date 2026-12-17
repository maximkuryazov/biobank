"use client";

import { Box, Input, Text, VStack } from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ActiveField } from "../hooks/useSeriesController";
import type { InputMode } from "../lib/inputMode";
import { previewPatientNumber } from "../lib/patientPreview";
import type { CellView } from "../lib/seriesCells";
import { LINEAR } from "../lib/tokens";

interface AliquotEditorProps {
  selectedCoord: string | null;
  cell: CellView | null;
  activeField: ActiveField;
  inputMode: InputMode;
  scanInputLvl: string;
  scanInputCsp: string;
  lvlBlocked: boolean;
  lvlChecking: boolean;
  lvlConflictStandBarcode: string | null;
  cspDuplicate: boolean;
  cspConflictStandBarcode: string | null;
  onScanInputLvlChange: (v: string) => void;
  onScanInputCspChange: (v: string) => void;
  onScanSubmitLvl: () => void;
  onScanSubmitCsp: () => void;
  comment: string;
  onCommentChange: (v: string) => void;
  onCommentBlur: () => void;
}

const CYRILLIC_PATTERN = /[Ѐ-ӿ]/;

function ScanField({
  label,
  color,
  value,
  onChange,
  onEnter,
  placeholder,
  disabled,
  blocked,
  helperText,
  inputRef,
  submitLabel,
  onSubmit,
  submitDisabled,
}: {
  label: string;
  color: string;
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
  placeholder: string;
  disabled: boolean;
  blocked: boolean;
  helperText?: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  submitLabel: string | null;
  onSubmit: () => void;
  submitDisabled: boolean;
}) {
  return (
    <Box>
      <Text fontSize="11px" lineHeight="1.2" fontWeight="700" color={color} marginBottom="0.5">
        {label}
      </Text>
      <Box display="flex" gap="2">
        <Input
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onEnter();
          }}
          placeholder={placeholder}
          disabled={disabled}
          size="sm"
          flex="1"
          fontFamily={LINEAR.mono}
          fontSize="13px"
          borderWidth={blocked ? "1.5px" : "1px"}
          borderColor={disabled ? LINEAR.hairline : blocked ? LINEAR.danger : color}
          backgroundColor={disabled ? LINEAR.surfaceMuted : LINEAR.surface}
          color={LINEAR.text}
        />
        {submitLabel && (
          <Button size="sm" variant="outline" onClick={onSubmit} disabled={submitDisabled}>
            {submitLabel}
          </Button>
        )}
      </Box>
      {helperText && (
        <Text fontSize="11px" color={LINEAR.danger} marginTop="1">
          {helperText}
        </Text>
      )}
    </Box>
  );
}

export function AliquotEditor({
  selectedCoord,
  cell,
  activeField,
  inputMode,
  scanInputLvl,
  scanInputCsp,
  lvlBlocked,
  lvlChecking,
  lvlConflictStandBarcode,
  cspDuplicate,
  cspConflictStandBarcode,
  onScanInputLvlChange,
  onScanInputCspChange,
  onScanSubmitLvl,
  onScanSubmitCsp,
  comment,
  onCommentChange,
  onCommentBlur,
}: AliquotEditorProps) {
  const lvlInputRef = useRef<HTMLInputElement>(null);
  const cspInputRef = useRef<HTMLInputElement>(null);
  const patient = cell?.csp ? previewPatientNumber(cell.csp) : null;
  const lvlHasCyrillic = CYRILLIC_PATTERN.test(scanInputLvl);

  useEffect(() => {
    if (!selectedCoord) return;
    if (inputMode === "barcode_only") {
      cspInputRef.current?.focus();
      return;
    }
    if (inputMode === "lvl_only") {
      lvlInputRef.current?.focus();
      return;
    }
    (activeField === "csp" ? cspInputRef : lvlInputRef).current?.focus();
  }, [selectedCoord, inputMode, activeField]);

  const showLvl = inputMode !== "barcode_only";
  const showCsp = inputMode !== "lvl_only";
  const [isCspInvalid, setIsCspInvalid] = useState(false);
  
  return (
    <VStack
      align="stretch"
      gap="1.5"
      backgroundColor={LINEAR.surface}
      borderWidth="1px"
      borderColor={LINEAR.hairline}
      borderRadius="8px"
      padding="2"
      flex="1"
      minHeight="0"
    >
      <Text fontSize="13px" lineHeight="1.2" fontWeight="700" color={LINEAR.text}>
        Редактирование аликвоты
      </Text>

      <Box>
        <Text fontSize="12px" lineHeight="1.2" fontWeight="600" color={LINEAR.textMuted} marginBottom="1">
          Сканирование штрихкода
        </Text>
        {selectedCoord && (
          <Text fontFamily={LINEAR.mono} fontSize="14px" lineHeight="1.2" fontWeight="700" color={LINEAR.accent} marginBottom="1">
            {selectedCoord}
          </Text>
        )}

        <VStack align="stretch" gap="1.5">
          {showLvl && (
            <ScanField
              label="ЛВЛ"
              color={LINEAR.accentLvl}
              value={scanInputLvl}
              onChange={onScanInputLvlChange}
              onEnter={() => (inputMode === "both" ? cspInputRef.current?.focus() : onScanSubmitLvl())}
              placeholder={selectedCoord ? "Сканируйте ЛВЛ…" : "Сканируйте ЛВЛ или ЦСП…"}
              disabled={!selectedCoord}
              blocked={lvlBlocked || lvlHasCyrillic}
              helperText={
                lvlHasCyrillic
                  ? "Похоже, включена русская раскладка клавиатуры — переключите на английскую и введите ЛВЛ заново"
                  : lvlBlocked && !lvlChecking && scanInputLvl.trim()
                    ? lvlConflictStandBarcode
                      ? `ЛВЛ уже используется в штативе ${lvlConflictStandBarcode} — ввод заблокирован`
                      : "ЛВЛ уже существует — ввод заблокирован"
                    : undefined
              }
              inputRef={lvlInputRef}
              submitLabel={inputMode === "lvl_only" ? "Ввод ↵" : null}
              onSubmit={onScanSubmitLvl}
              submitDisabled={!selectedCoord || !scanInputLvl.trim() || lvlBlocked || lvlHasCyrillic}
            />
          )}
          {showCsp && (
            <ScanField
              label="ЦСП"
              color={LINEAR.accentCsp}
              value={scanInputCsp}
              onChange={(val) => {
                const hasInvalidChars = /^[a-zA-Z0-9а-яА-ЯёЁ ]{12}$/.test(val);
                const isTooLong = val.length > 100;
                setIsCspInvalid(hasInvalidChars || isTooLong);
                onScanInputCspChange(val);
              }}
              onEnter={isCspInvalid ? () => {} : onScanSubmitCsp}
              placeholder={selectedCoord ? "Сканируйте ЦСП…" : "Сканируйте ЛВЛ или ЦСП…"}
              disabled={!selectedCoord}
              blocked={(cspDuplicate && !!scanInputCsp.trim()) || isCspInvalid}
              helperText={
                cspDuplicate && scanInputCsp.trim()
                  ? cspConflictStandBarcode
                    ? `ЦСП уже используется в штативе ${cspConflictStandBarcode} — потребуется подтверждение`
                    : "ЦСП уже встречался — потребуется подтверждение"
                  : undefined
              }
              inputRef={cspInputRef}
              submitLabel="Ввод ↵"
              onSubmit={isCspInvalid ? () => {} : onScanSubmitCsp}
              submitDisabled={!selectedCoord || !scanInputCsp.trim() || isCspInvalid}
            />
          )}
        </VStack>
      </Box>

      <Box borderTopWidth="1px" borderTopColor={LINEAR.hairline} paddingTop="3" flex="1" minHeight="0" overflowY="auto">
        {!selectedCoord ? (
          <Text fontSize="13px" color={LINEAR.textFaint} textAlign="center" paddingY="6">
            Выберите позицию на штативе или в серии
          </Text>
        ) : (
          <VStack align="stretch" gap="2.5">
            {inputMode !== "barcode_only" && (
              <Box>
                <Text fontSize="11px" fontWeight="600" color={LINEAR.accentLvl} marginBottom="0.5">
                  ЛВЛ
                </Text>
                <Text fontFamily={LINEAR.mono} fontSize="13px" color={cell?.lvl ? LINEAR.text : LINEAR.textFaint}>
                  {cell?.lvl ?? "—"}
                </Text>
              </Box>
            )}
            {inputMode !== "lvl_only" && (
              <Box>
                <Text fontSize="11px" fontWeight="600" color={LINEAR.accentCsp} marginBottom="0.5">
                  ЦСП
                </Text>
                <Text fontFamily={LINEAR.mono} fontSize="13px" color={cell?.csp ? LINEAR.text : LINEAR.textFaint}>
                  {cell?.csp ?? "—"}
                </Text>
              </Box>
            )}
            {cell?.csp && (
              <Box>
                <Text fontSize="11px" fontWeight="600" color={LINEAR.textMuted} marginBottom="0.5">
                  Пациент (превью)
                </Text>
                <Text fontFamily={LINEAR.mono} fontSize="13px" color={patient ? LINEAR.text : LINEAR.textFaint}>
                  {patient ?? "—"}
                </Text>
              </Box>
            )}
            <Box>
              <Text fontSize="11px" fontWeight="600" color={LINEAR.textFaint} marginBottom="0.5">
                Комментарий
              </Text>
              <Textarea
                value={comment}
                onChange={(e) => {
                  onCommentChange(e.target.value.slice(0, 500))}
                }
                onBlur={onCommentBlur}
                rows={3}
                placeholder="необязательно"
                fontSize="12px"
                backgroundColor={LINEAR.surfaceMuted}
                borderColor={LINEAR.hairline}
                resize="none"
                maxLength={500}
              />
            </Box>
          </VStack>
        )}
      </Box>
    </VStack>
  );
}

// BankID's recommended user messages (RFA) and the hint codes they answer, for an order started on the same device.
// Source: https://developers.bankid.com/ui-resources/user-messages and the hint code tables at
// https://developers.bankid.com/api-references/auth--sign/collect, read 2026-12-18.

export type SajnLoginLanguage = "sv" | "en";

export type SajnLoginMessageId =
  | "RFA1"
  | "RFA2"
  | "RFA3"
  | "RFA5"
  | "RFA6"
  | "RFA8"
  | "RFA9"
  | "RFA13"
  | "RFA15"
  | "RFA16"
  | "RFA17"
  | "RFA21"
  | "RFA22"
  | "RFA23"
  | "RFA24"
  | "RFA25"
  | "RFA26"
  | "RFA27"
  | "RFA28"
  | "RFA29"
  | "RFA30"
  | "UPDATE_APP";

export type SajnLoginMessages = Record<SajnLoginMessageId, string>;

// RFA15 and RFA17 are the (B) and (A) variants for a phone. UPDATE_APP answers `notSupportedByUserApp`, which BankID
// asks the RP to explain without naming an RFA.
export const BANKID_MESSAGES: Record<SajnLoginLanguage, SajnLoginMessages> = {
  sv: {
    RFA1: "Starta BankID-appen.",
    RFA2: "Du verkar inte ha BankID-appen. Installera den och skaffa ett BankID.",
    RFA3: "Åtgärden avbröts. Försök igen.",
    RFA5: "Något gick fel. Försök igen.",
    RFA6: "Åtgärden avbröts.",
    RFA8: "BankID-appen svarar inte. Kontrollera att den är startad och att du har internetanslutning. Försök sedan igen.",
    RFA9: "Skriv in din säkerhetskod i BankID-appen och välj Identifiera eller Skriv under.",
    RFA13: "Försöker starta BankID-appen.",
    RFA15:
      "Söker efter BankID. Säkerställ att du har ett giltigt BankID på den här enheten.",
    RFA16:
      "Ditt BankID är för gammalt eller spärrat. Använd ett annat BankID eller skaffa ett nytt hos din bank.",
    RFA17:
      "Du verkar inte ha BankID-appen. Installera den och skaffa ett BankID hos din bank.",
    RFA21: "En identifiering eller underskrift pågår.",
    RFA22: "Något gick fel. Försök igen.",
    RFA23: "Fotografera och läs av din ID-handling med BankID-appen.",
    RFA24: "Gör en ansiktsigenkänning i BankID-appen.",
    RFA25: "Välj hur du vill bekräfta din identitet i BankID-appen.",
    RFA26: "Kontrollen av din ID-handling misslyckades. Försök igen.",
    RFA27: "Ansiktsigenkänningen misslyckades. Försök igen.",
    RFA28:
      "Din enhet saknar den läsare som behövs för att kontrollera ID-handlingar.",
    RFA29:
      "Du har flera BankID på din enhet. Du behöver radera alla utom ett BankID för att kunna slutföra identifieringen. Det gör du under Meny - Inställningar i din BankID-app.",
    RFA30: "Bekräftelsen av din identitet misslyckades. Försök igen.",
    UPDATE_APP:
      "Uppdatera BankID-appen till den senaste versionen och försök igen.",
  },
  en: {
    RFA1: "Start your BankID app.",
    RFA2: "You don't seem to have the BankID app. Install the app and get a BankID.",
    RFA3: "The action was cancelled. Please try again.",
    RFA5: "Something went wrong. Please try again.",
    RFA6: "The action was cancelled.",
    RFA8: "The BankID app is not responding. Please check that it's started and that you have internet access. Try again.",
    RFA9: "Enter your security code in the BankID app and select Identify or Sign.",
    RFA13: "Trying to start your BankID app.",
    RFA15:
      "Searching for BankID. Make sure you have a valid BankID on this device.",
    RFA16:
      "Your BankID is blocked or too old. Please use another BankID or get a new one from your bank.",
    RFA17:
      "You don't seem to have the BankID app. Please install it and get a BankID from your bank.",
    RFA21: "An identification or signing is in progress.",
    RFA22: "Something went wrong. Please try again.",
    RFA23: "Take a photo of, and scan, your ID document with the BankID app.",
    RFA24: "Perform facial recognition in your BankID app.",
    RFA25: "Select how to confirm your identity in your BankID app.",
    RFA26: "The verification of your ID document failed. Please try again.",
    RFA27: "The facial recognition failed. Please try again.",
    RFA28: "Your device doesn't have the reader needed to verify ID documents.",
    RFA29:
      "You have several BankID on your device. You need to delete all but one BankID to be able to complete the identification. This is done under Menu - Settings in your BankID app.",
    RFA30: "The verification of your identity failed. Please try again.",
    UPDATE_APP: "Update the BankID app to the latest version and try again.",
  },
};

const PENDING: Record<string, SajnLoginMessageId> = {
  outstandingTransaction: "RFA13",
  noClient: "RFA1",
  started: "RFA15",
  userSign: "RFA9",
  processing: "RFA21",
  userMrtd: "RFA23",
  userFace: "RFA24",
  userStepUp: "RFA25",
  userCallConfirm: "RFA21",
};

const FAILED: Record<string, SajnLoginMessageId> = {
  expiredTransaction: "RFA8",
  certificateErr: "RFA16",
  userCancel: "RFA6",
  cancelled: "RFA3",
  startFailed: "RFA17",
  userDeclinedCall: "RFA22",
  notSupportedByUserApp: "UPDATE_APP",
  transactionRiskBlocked: "RFA22",
  mrtdVerificationFailed: "RFA26",
  facialRecognitionFailed: "RFA27",
  nfcNotSupportedByDevice: "RFA28",
  multipleBankIdsOnDevice: "RFA29",
  stepUpFailed: "RFA30",
};

const lookup = (
  table: Record<string, SajnLoginMessageId>,
  hintCode: string | null,
) => (hintCode && Object.hasOwn(table, hintCode) ? table[hintCode] : undefined);

/**
 * The message to show for a poll. BankID adds hint codes without notice: an unknown one gets RFA21 while pending
 * and RFA22 after a failure. An `EXPIRED` login without a known hint code gets RFA8.
 */
export const bankIdMessageId = (
  status: "PENDING" | "FAILED" | "EXPIRED",
  hintCode: string | null,
): SajnLoginMessageId => {
  if (status === "PENDING") return lookup(PENDING, hintCode) ?? "RFA21";

  return lookup(FAILED, hintCode) ?? (status === "EXPIRED" ? "RFA8" : "RFA22");
};

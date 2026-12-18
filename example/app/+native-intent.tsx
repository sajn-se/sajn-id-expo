import { isSajnLoginReturn } from "@sajn/id-expo";

import { RETURN_URL } from "../lib/fake-backend";

// BankID's return only brings the app back. The hook's polling finishes the login.
export const redirectSystemPath = ({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) => {
  if (isSajnLoginReturn(path, RETURN_URL)) return initial ? "/" : null;

  return path;
};

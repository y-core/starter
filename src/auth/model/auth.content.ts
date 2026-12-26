export const content = {
  menu: { signin: "Sign in", signup: "Sign up" },
  stepUp: {
    figure: "403",
    title: "Confirm it's you",
    description: "This page needs a recent confirmation of your identity. You confirm it at the account service and come straight back here.",
    actionLabel: "Confirm it's you",
  },
  forbidden: {
    figure: "403",
    title: "Administrators only",
    description: "Your account does not have access to this page.",
    actionLabel: "Go to your account",
  },
  unavailable: {
    figure: "503",
    title: "Sign-in is unavailable",
    description: "The account service cannot be reached right now. Try again in a few minutes.",
    actionLabel: "Go to the home page",
  },
  backups: {
    title: "Backups",
    description: "Every dump of this database in the backups bucket, newest first. A complete one is copied to disk with the command beside it.",
    empty: "No backup of this database has been taken yet.",
    failed: { title: "The backups cannot be listed", description: "The backups bucket could not be read just now. Try again in a few minutes." },
    table: "Database backups",
    columns: { takenAt: "Taken", size: "Size", status: "Status", copy: "Copy to disk" },
    complete: "Complete",
    incomplete: "Incomplete",
    incompleteNote: "The run never finished, so this is not a backup.",
  },
} as const;

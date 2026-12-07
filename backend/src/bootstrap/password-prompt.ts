import { StringDecoder } from "node:string_decoder";
import { BootstrapConfigurationError } from "./bootstrap-admin.config";

export function promptForHiddenPassword(
  promptMessage = "Administrator password (input hidden): ",
  nonInteractiveMessage = "Set BOOTSTRAP_ADMIN_PASSWORD in the process environment when running without an interactive terminal.",
): Promise<string> {
  const input = process.stdin;
  const output = process.stdout;

  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
    return Promise.reject(
      new BootstrapConfigurationError(nonInteractiveMessage),
    );
  }

  const decoder = new StringDecoder("utf8");
  const previousRawMode = input.isRaw;

  return new Promise((resolve, reject) => {
    let password = "";
    let settled = false;

    const cleanup = (): void => {
      input.off("data", onData);
      input.setRawMode(previousRawMode ?? false);
      input.pause();
      output.write("\n");
    };

    const finish = (error?: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error) {
        reject(error);
      } else {
        resolve(password);
      }
    };

    const onData = (chunk: Buffer): void => {
      for (const character of decoder.write(chunk)) {
        if (character === "\r" || character === "\n") {
          password += decoder.end();
          finish();
          return;
        }
        if (character === "\u0003" || character === "\u0004") {
          finish(new BootstrapConfigurationError("Password prompt cancelled."));
          return;
        }
        if (character === "\u007f" || character === "\b") {
          password = [...password].slice(0, -1).join("");
        } else if (character >= " " && character !== "\u007f") {
          password += character;
        }
      }
    };

    output.write(promptMessage);
    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

- **Starting the vault on a port another program uses.** If some other program
  on the vault's port answered with any JSON (many do, even for a page they
  don't have), the launcher took it for the vault: it said "RP Card Vault is
  already running", opened that program's address in your browser and quit.
  Now it checks the answer really came from the vault, and otherwise says the
  port is in use by something that isn't the vault and suggests another port.

- **Restoring an archive that another zip tool re-encrypted.** The vault's own
  archives use AES-256, but tools like WinZip or 7-Zip can also encrypt with
  AES-128 or AES-192. An archive like that was refused with "wrong password",
  even with the right one. Now all three open, and a wrong password is still
  refused.


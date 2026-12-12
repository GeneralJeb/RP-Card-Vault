- **Cards stored as plain JSON inside a PNG keep their accents and emoji.**
  Most PNG cards hold their data in base64, but some tools write the JSON as
  it is. Its accented letters, curly quotes and emoji came out garbled ("Zoë"
  read as "ZoÃ«"), and Save to card would have written the garbled text into
  the file. They now read as they were written.

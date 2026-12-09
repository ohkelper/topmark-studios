' BlockReels by TopMark Studios: starts the app with no Command Prompt window
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Environment("Process")("TOPMARK_APP") = "1"
sh.Run "node bin\ui.js", 0, False

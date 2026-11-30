# bun scripts/record-conventions.ts が .decopin-demo/conventions/not-found/{before,after} を
# build してから実行する。方針は site/demos/conventions/README.md
Output site/assets/conventions/not-found.mp4
Set Shell "bash"
Set FontSize 18
Set Width 960
Set Height 1100
Set Padding 24
Set TypingSpeed 45ms
Set Theme "Catppuccin Mocha"

Hide
Type `cd .decopin-demo/conventions/not-found/before && . ../../env.sh && __use . && clear`
Enter
Sleep 500ms
Show

Type "ls app/user"
Sleep 400ms
Enter
Sleep 800ms
Type "mycli user show alcie"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli user shwo"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli nope"
Sleep 400ms
Enter
Sleep 1.5s

Hide
Type "__after"
Enter
Sleep 500ms
Show

Type "# add app/user/not-found.tsx"
Enter
Sleep 600ms
Type "cat app/user/not-found.tsx"
Sleep 400ms
Enter
Sleep 2.5s
Type "mycli user show alcie"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli user shwo"
Sleep 400ms
Enter
Sleep 1.5s
Type "mycli nope"
Sleep 400ms
Enter
Sleep 10s

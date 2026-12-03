# Contributing to PEEKO

Thanks for helping out!

## Report a bug or ask for a feature

Open an [issue](https://github.com/Scripts-By-Hamza/peeko/issues/new/choose). For bugs, please add your Windows version, the PEEKO version (Settings → About) and the steps to make it happen.

## Send a change

1. Fork the repo and make a branch: `git checkout -b my-change`.
2. Set up the tools listed in the README under **Build it yourself**.
3. Run `npm run tauri dev` and check your change in the real app. For UI-only work, `npm run dev` opens the UI in a browser with fake data.
4. Make sure `npx tsc --noEmit` passes.
5. Open a pull request that says what changed and why. Screenshots help for UI changes.

Keep pull requests small and focused on one thing.

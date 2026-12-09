# Local Site Search Add-on

A [Local](https://localwp.com/) add-on that adds a search field to the sites list, so you can find a site by name instantly instead of scrolling through the sidebar.

Local has no built-in way to search sites. If you keep dozens of them in groups, this fixes that.

![Site Search in the Local sites list](docs/screenshot.png)

## Features

* Search field right under the **Local sites** header, styled to match Local's UI
* Filters the list as you type (case-insensitive, matches any part of the site name)
* Works across groups; groups with no matches are hidden
* `Cmd/Ctrl + K` focuses the field, `Esc` clears it, `Enter` opens the first match
* "No sites found" state when nothing matches
* No build step and no dependencies: plain JavaScript

## Installation

1. Clone the repository into Local's add-ons directory:

   * macOS: `~/Library/Application Support/Local/addons`
   * Windows: `C:\Users\<username>\AppData\Roaming\Local\addons`
   * Linux: `~/.config/Local/addons`

   Replace `Local` with `Local Beta` in these paths if you use Local Beta.

   ```
   cd ~/Library/Application\ Support/Local/addons
   git clone https://github.com/nixory/local-site-search.git
   ```

2. Enable the add-on. Open Local, go to **Add-ons** and enable **Site Search**.

   If it does not show up there, add it to `enabled-addons.json` manually:

   * macOS: `~/Library/Application Support/Local/enabled-addons.json`
   * Windows: `C:\Users\<username>\AppData\Roaming\Local\enabled-addons.json`
   * Linux: `~/.config/Local/enabled-addons.json`

   ```json
   {
     "local-site-search": true
   }
   ```

   Keep any entries that are already in the file and just add this one.

3. Fully quit Local (`Cmd+Q` / `Alt+F4`) and start it again.

If you prefer to keep the source elsewhere, clone it anywhere and symlink the folder into the add-ons directory:

```
git clone https://github.com/nixory/local-site-search.git ~/code/local-site-search
ln -s ~/code/local-site-search ~/Library/Application\ Support/Local/addons/local-site-search
```

## Usage

| Action | Result |
| --- | --- |
| Type in the field | Filters the sites list |
| `Cmd/Ctrl + K` | Focuses the search field |
| `Enter` | Opens the first matching site |
| `Esc` or the × button | Clears the search |

## How it works

The add-on only has a renderer script (`lib/renderer.js`). Local does not expose a hook for the sites list, so the script works on the rendered DOM:

1. It finds the **Local sites** title (ignoring the same label in the left navigation).
2. It finds the scrollable list inside the sites sidebar and inserts a sticky search field at its top.
3. It hides non-matching rows with a `data-lss-hidden` attribute. An attribute is used instead of a CSS class because Local re-renders rows on hover and would overwrite the class.
4. A `MutationObserver` re-applies the filter whenever Local re-renders the list.

Because it relies on the page structure rather than on a public API, a major Local UI redesign can break it.

## Compatibility

Developed and tested on **Local 10.2.0 on macOS**. Windows and Linux should work the same way (the add-on does not use any OS-specific code) but have not been tested.

## Troubleshooting

If the search field does not appear:

1. Make sure the add-on is enabled and Local was fully restarted.
2. Open DevTools in Local (**View → Toggle Developer Tools**) and look in the Console for messages starting with `[local-site-search]`.
3. Open an issue and include that message. It lists the structure around the sites title, which is enough to fix the selectors.

## Development

There is nothing to build. Edit `lib/renderer.js`, then restart Local to reload it.

```
local-site-search/
├── package.json      add-on manifest
└── lib/
    ├── main.js       empty main-process entry (required by Local)
    └── renderer.js   all of the logic
```

For more on writing add-ons, see the [Local add-on documentation](https://build.localwp.com/) and the [Local add-on API](https://getflywheel.github.io/local-addon-api).

## License

MIT

import AppIntents

struct Scorciatoie: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: IniziaSeduta(), phrases: ["Inizia la seduta in \(.applicationName)", "Allenamento in \(.applicationName)"], shortTitle: "Inizia la seduta",
            systemImageName: "dumbbell.fill")
    }
}

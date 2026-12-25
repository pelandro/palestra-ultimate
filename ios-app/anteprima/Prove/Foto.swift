import XCTest

// Per ogni stato: Dynamic Island compatta, aperta e schermata di blocco. Le foto vanno nella cartella FOTO del computer che esegue la prova.
final class Foto: XCTestCase {
    func testStati() throws {
        let molla = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for stato in ["serie", "recupero", "finito"] {
            let app = XCUIApplication()
            app.launchEnvironment["STATO"] = stato
            app.launch()
            sleep(3)
            XCUIDevice.shared.press(.home)
            sleep(stato == "recupero" ? 4 : stato == "serie" ? 12 : 50) // la prima volta la vista ci mette un po'; «finito» deve scadere
            try salva("\(stato)-1-isola")
            molla.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.035)).press(forDuration: 1.2)
            sleep(1)
            try salva("\(stato)-2-isola-aperta")
            XCUIDevice.shared.press(.home)
            sleep(1)
            blocca()
            sleep(2)
            blocca() // riaccende lo schermo
            sleep(3)
            for nome in ["Allow", "Always Allow"] where molla.buttons[nome].exists { molla.buttons[nome].tap(); sleep(2) }
            try salva("\(stato)-3-blocco")
            XCUIDevice.shared.press(.home)
            sleep(2)
        }
    }

    // il tasto laterale non ha un'interfaccia pubblica: serve solo a questa prova, mai nell'app
    private func blocca() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")) }

    private func salva(_ nome: String) throws {
        let cartella = ProcessInfo.processInfo.environment["FOTO"] ?? NSTemporaryDirectory()
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: cartella).appendingPathComponent("\(nome).png"))
    }
}

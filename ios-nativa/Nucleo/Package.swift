// swift-tools-version: 5.9
import PackageDescription

// Ciò che non ha bisogno dello schermo: archivio, copie, protocollo con il motore, misura del movimento. Si prova anche su Linux (swift test).
let package = Package(
    name: "Nucleo",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "Nucleo", targets: ["Nucleo"]), .library(name: "Visione", targets: ["Visione"])],
    targets: [
        .systemLibrary(name: "CSQLite", pkgConfig: "sqlite3", providers: [.apt(["libsqlite3-dev"])]),
        .target(name: "Nucleo", dependencies: [.target(name: "CSQLite", condition: .when(platforms: [.linux]))]),
        // il riconoscimento del corpo: solo dove c'è Vision (iPhone e Mac); su Linux è vuoto
        .target(name: "Visione", dependencies: ["Nucleo"]),
        // il banco di prova sui filmati veri con riferimento ottico: solo Mac, mai nell'app
        .executableTarget(name: "BancoPosa", dependencies: ["Nucleo", "Visione"]),
        .testTarget(name: "NucleoTests", dependencies: ["Nucleo"])
    ]
)

// swift-tools-version: 5.9
import PackageDescription

// Ciò che non ha bisogno dello schermo: archivio, copie, protocollo con il motore. Si prova anche su Linux (swift test).
let package = Package(
    name: "Nucleo",
    platforms: [.iOS(.v17), .macOS(.v14)],
    products: [.library(name: "Nucleo", targets: ["Nucleo"])],
    targets: [
        .systemLibrary(name: "CSQLite", pkgConfig: "sqlite3", providers: [.apt(["libsqlite3-dev"])]),
        .target(name: "Nucleo", dependencies: [.target(name: "CSQLite", condition: .when(platforms: [.linux]))]),
        .testTarget(name: "NucleoTests", dependencies: ["Nucleo"]),
    ]
)

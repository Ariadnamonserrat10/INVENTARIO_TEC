using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Text;

internal static class InstaladorSigai
{
    private const string Recurso = "SIGAI.zip";

    private static string RutaPreferida()
    {
        string forzado = Environment.GetEnvironmentVariable("SIGAI_DESTINO");
        if (!string.IsNullOrWhiteSpace(forzado)) return forzado;

        string fijo = @"C:\SIGAI";
        try
        {
            if (Directory.Exists(fijo))
            {
                string prueba = Path.Combine(fijo, ".sigai-prueba");
                File.WriteAllText(prueba, "ok");
                File.Delete(prueba);
                return fijo;
            }
        }
        catch
        {
            // Sin permiso sobre C:\SIGAI: se instala en el perfil del usuario.
        }

        return Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "SIGAI"
        );
    }

    private static void Pausa()
    {
        Console.WriteLine();
        Console.Write("Presiona Enter para cerrar...");
        Console.ReadLine();
    }

    private static int Ejecutar(string archivo, string argumentos)
    {
        var inicio = new ProcessStartInfo(archivo, argumentos)
        {
            UseShellExecute = false,
            CreateNoWindow = true
        };
        using (Process proceso = Process.Start(inicio))
        {
            proceso.WaitForExit();
            return proceso.ExitCode;
        }
    }

    private static void Copiar(string origen, string destino)
    {
        Directory.CreateDirectory(destino);
        foreach (string carpeta in Directory.GetDirectories(origen, "*", SearchOption.AllDirectories))
        {
            string relativa = carpeta.Substring(origen.Length).TrimStart(Path.DirectorySeparatorChar);
            Directory.CreateDirectory(Path.Combine(destino, relativa));
        }

        foreach (string archivo in Directory.GetFiles(origen, "*", SearchOption.AllDirectories))
        {
            string relativa = archivo.Substring(origen.Length).TrimStart(Path.DirectorySeparatorChar);
            string objetivo = Path.Combine(destino, relativa);
            Directory.CreateDirectory(Path.GetDirectoryName(objetivo));
            File.Copy(archivo, objetivo, true);
        }
    }

    private static void CrearAcceso(string destino, string nombre, string carpetaDestino)
    {
        try
        {
            string enlace = Path.Combine(carpetaDestino, nombre + ".lnk");
            Type tipo = Type.GetTypeFromProgID("WScript.Shell");
            if (tipo == null) return;

            object shell = Activator.CreateInstance(tipo);
            object acceso = tipo.InvokeMember(
                "CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { enlace }
            );
            Type tipoAcceso = acceso.GetType();
            tipoAcceso.InvokeMember("TargetPath", BindingFlags.SetProperty, null, acceso,
                new object[] { Path.Combine(destino, "INICIAR.cmd") });
            tipoAcceso.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, acceso,
                new object[] { destino });
            tipoAcceso.InvokeMember("IconLocation", BindingFlags.SetProperty, null, acceso,
                new object[] { Path.Combine(Environment.SystemDirectory, "shell32.dll") + ",21" });
            tipoAcceso.InvokeMember("Description", BindingFlags.SetProperty, null, acceso,
                new object[] { "SIGAI - Inventario institucional" });
            tipoAcceso.InvokeMember("Save", BindingFlags.InvokeMethod, null, acceso, null);
        }
        catch
        {
            // El acceso directo es opcional; la instalación ya quedó completa.
        }
    }

    private static void AbrirConsola(string archivo, string trabajo)
    {
        var inicio = new ProcessStartInfo("cmd.exe")
        {
            Arguments = "/c start \"SIGAI\" cmd.exe /k \"" + archivo + "\"",
            WorkingDirectory = trabajo,
            UseShellExecute = false
        };
        Process.Start(inicio);
    }

    private static string ComillaPowerShell(string valor)
    {
        return valor.Replace("'", "''");
    }

    public static int Main()
    {
        Console.Title = "SIGAI - Instalador";
        try
        {
            Console.OutputEncoding = Encoding.UTF8;
        }
        catch
        {
            // Algunas consolas antiguas no permiten cambiar la codificación.
        }

        try
        {
            Console.WriteLine();
            Console.WriteLine("  SIGAI - Instalador para Windows");
            Console.WriteLine("  ================================");
            Console.WriteLine("  Incluye la aplicacion compilada, Node y los scripts de apoyo.");
            Console.WriteLine("  Requiere PostgreSQL 14 o superior instalado y en ejecucion.");
            Console.WriteLine();

            string destino = RutaPreferida();
            bool existente = File.Exists(Path.Combine(destino, ".env"));
            string palabra = existente ? "ACTUALIZAR" : "INSTALAR";

            Console.WriteLine("  Destino: " + destino);
            Console.WriteLine(existente
                ? "  Ya existe una instalacion. Se actualizaran los archivos y se conservara .env."
                : "  Se creara una instalacion nueva en este equipo.");
            Console.WriteLine();
            Console.Write("  Escribe " + palabra + " para continuar: ");
            string respuesta = (Console.ReadLine() ?? "").Trim();
            if (!string.Equals(respuesta, palabra, StringComparison.OrdinalIgnoreCase))
            {
                Console.WriteLine("  Instalacion cancelada. No se modifico nada.");
                return 1;
            }

            Directory.CreateDirectory(destino);
            string zip = Path.Combine(Path.GetTempPath(), "sigai-" + Guid.NewGuid().ToString("N") + ".zip");
            using (Stream recurso = Assembly.GetExecutingAssembly().GetManifestResourceStream(Recurso))
            {
                if (recurso == null) throw new Exception("El paquete interno no esta disponible.");
                using (FileStream salida = File.Create(zip))
                {
                    recurso.CopyTo(salida);
                }
            }

            string staging = Path.Combine(Path.GetTempPath(), "sigai-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(staging);
            Console.WriteLine();
            Console.WriteLine("  Extrayendo archivos...");
            string comando = "Expand-Archive -LiteralPath '" + ComillaPowerShell(zip) +
                "' -DestinationPath '" + ComillaPowerShell(staging) + "' -Force";
            int codigo = Ejecutar("powershell.exe",
                "-NoProfile -ExecutionPolicy Bypass -Command \"" + comando + "\"");
            if (codigo != 0) throw new Exception("No se pudo descomprimir el paquete interno.");

            string envPrevio = existente
                ? File.ReadAllText(Path.Combine(destino, ".env"))
                : null;

            Console.WriteLine("  Copiando a " + destino + "...");
            Copiar(staging, destino);

            if (envPrevio != null)
            {
                File.WriteAllText(
                    Path.Combine(destino, ".env"),
                    envPrevio,
                    new UTF8Encoding(false)
                );
            }

            try { File.Delete(zip); } catch { }
            try { Directory.Delete(staging, true); } catch { }

            bool prueba = Environment.GetEnvironmentVariable("SIGAI_SIN_ABRIR") == "1";

            if (!prueba)
            {
                CrearAcceso(destino, "SIGAI",
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
                CrearAcceso(destino, "SIGAI",
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs));
            }

            Console.WriteLine();
            Console.WriteLine("  Instalacion copiada correctamente.");
            if (!prueba) Console.WriteLine("  Acceso directo creado en el escritorio: SIGAI");

            if (prueba)
            {
                Console.WriteLine("  Prueba de extraccion completada; no se abrio nada mas.");
                return 0;
            }

            if (existente)
            {
                Console.WriteLine("  Se conservo la configuracion y la base de datos actual.");
                Console.WriteLine("  Se abrira el sistema. Para reinstalar la base usa INSTALAR.cmd.");
                AbrirConsola(Path.Combine(destino, "INICIAR.cmd"), destino);
            }
            else
            {
                Console.WriteLine("  Se abrira el instalador de la base de datos.");
                Console.WriteLine("  Escribe la contrasena del usuario postgres cuando la pida.");
                AbrirConsola(Path.Combine(destino, "INSTALAR.cmd"), destino);
            }

            return 0;
        }
        catch (Exception error)
        {
            Console.WriteLine();
            Console.WriteLine("  ERROR: " + error.Message);
            Pausa();
            return 1;
        }
    }
}

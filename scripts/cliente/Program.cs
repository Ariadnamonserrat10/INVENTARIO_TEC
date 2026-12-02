using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;

internal static class ClienteSigai
{
    private static string Carpeta()
    {
        string forzada = Environment.GetEnvironmentVariable("SIGAI_CLIENTE_DIR");
        if (!string.IsNullOrWhiteSpace(forzada)) return forzada;

        return Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "SIGAI-Cliente"
        );
    }

    private static string RutaConfig()
    {
        return Path.Combine(Carpeta(), "config.txt");
    }

    private static string RutaInstalada()
    {
        return Path.Combine(Carpeta(), "SIGAI-Cliente.exe");
    }

    private static void Pausa()
    {
        Console.WriteLine();
        Console.Write("Presiona Enter para cerrar...");
        Console.ReadLine();
    }

    private static bool Preguntar(string mensaje)
    {
        Console.Write(mensaje);
        string respuesta = (Console.ReadLine() ?? "").Trim().ToLowerInvariant();
        return respuesta == "s" || respuesta == "si" || respuesta == "sí";
    }

    private static bool LeerConfig(out string lan, out string publica)
    {
        lan = "";
        publica = "";
        string ruta = RutaConfig();
        if (!File.Exists(ruta)) return false;

        foreach (string linea in File.ReadAllLines(ruta))
        {
            int indice = linea.IndexOf('=');
            if (indice <= 0) continue;
            string clave = linea.Substring(0, indice).Trim().ToLowerInvariant();
            string valor = linea.Substring(indice + 1).Trim();
            if (clave == "lan") lan = valor;
            else if (clave == "publica") publica = valor;
        }

        return lan.Length > 0 || publica.Length > 0;
    }

    private static void GuardarConfig(string lan, string publica)
    {
        Directory.CreateDirectory(Carpeta());
        string contenido = "lan=" + lan + Environment.NewLine +
            "publica=" + publica + Environment.NewLine;
        File.WriteAllText(RutaConfig(), contenido, new UTF8Encoding(false));
    }

    private static bool TienePuerto(string texto)
    {
        int inicio = texto.IndexOf("://", StringComparison.Ordinal);
        string autoridad = inicio >= 0 ? texto.Substring(inicio + 3) : texto;
        int barra = autoridad.IndexOf('/');
        if (barra >= 0) autoridad = autoridad.Substring(0, barra);
        return autoridad.Contains(":");
    }

    private static bool EsRedLocal(string host)
    {
        if (host.Equals("localhost", StringComparison.OrdinalIgnoreCase)) return true;
        if (host.StartsWith("192.168.", StringComparison.Ordinal)) return true;
        if (host.StartsWith("10.", StringComparison.Ordinal)) return true;
        if (host.StartsWith("172.", StringComparison.Ordinal)) return true;
        return host.IndexOf('.') < 0;
    }

    private static string Normalizar(string valor)
    {
        string texto = (valor ?? "").Trim();
        if (texto.Length == 0) return "";
        if (!texto.Contains("://")) texto = "http://" + texto;
        texto = texto.TrimEnd('/');

        try
        {
            var constructor = new UriBuilder(texto);
            if (constructor.Scheme == "http" && !TienePuerto(texto) && EsRedLocal(constructor.Host))
            {
                constructor.Port = 3001;
                texto = constructor.Uri.ToString().TrimEnd('/');
            }
        }
        catch
        {
            // Si la dirección no es válida, se guarda tal cual para avisar al probar.
        }

        return texto;
    }

    private static bool Probar(string baseUrl)
    {
        if (string.IsNullOrWhiteSpace(baseUrl)) return false;
        try
        {
            var peticion = (HttpWebRequest)WebRequest.Create(baseUrl.TrimEnd('/') + "/login");
            peticion.Method = "GET";
            peticion.Timeout = 3000;
            peticion.ReadWriteTimeout = 3000;
            peticion.AllowAutoRedirect = false;
            peticion.UserAgent = "SIGAI-Cliente";
            using (var respuesta = (HttpWebResponse)peticion.GetResponse())
            {
                return (int)respuesta.StatusCode < 500;
            }
        }
        catch (WebException error)
        {
            var respuesta = error.Response as HttpWebResponse;
            if (respuesta != null)
            {
                int codigo = (int)respuesta.StatusCode;
                respuesta.Close();
                return codigo < 500;
            }
            return false;
        }
        catch
        {
            return false;
        }
    }

    private static List<string> DireccionesDifusion()
    {
        var destinos = new List<string> { "255.255.255.255" };
        try
        {
            foreach (IPAddress direccion in Dns.GetHostAddresses(Dns.GetHostName()))
            {
                if (direccion.AddressFamily != AddressFamily.InterNetwork) continue;
                byte[] partes = direccion.GetAddressBytes();
                string difusion = partes[0] + "." + partes[1] + "." + partes[2] + ".255";
                if (!destinos.Contains(difusion)) destinos.Add(difusion);
            }
        }
        catch
        {
            // Sin nombres resolubles se usa solo la difusion global.
        }
        return destinos;
    }

    private static string Descubrir(int milisegundos)
    {
        try
        {
            using (var udp = new UdpClient())
            {
                udp.EnableBroadcast = true;
                udp.Client.ReceiveTimeout = 400;
                byte[] datos = Encoding.UTF8.GetBytes("SIGAI-DESCUBRIR");
                foreach (string destino in DireccionesDifusion())
                {
                    try
                    {
                        udp.Send(datos, datos.Length, new IPEndPoint(IPAddress.Parse(destino), 41234));
                    }
                    catch
                    {
                        // Algunas interfaces rechazan la difusion; se prueban las demas.
                    }
                }

                DateTime limite = DateTime.UtcNow.AddMilliseconds(milisegundos);
                while (DateTime.UtcNow < limite)
                {
                    try
                    {
                        var remoto = new IPEndPoint(IPAddress.Any, 0);
                        byte[] respuesta = udp.Receive(ref remoto);
                        string texto = Encoding.UTF8.GetString(respuesta).Trim();
                        if (!texto.StartsWith("SIGAI:", StringComparison.Ordinal)) continue;

                        foreach (string candidata in texto.Substring(6).Split('|'))
                        {
                            string url = candidata.Trim();
                            if (url.Length > 0 && Probar(url)) return url;
                        }
                    }
                    catch (SocketException)
                    {
                        break;
                    }
                }
            }
        }
        catch
        {
            // Sin descubrimiento se cae al modo manual.
        }
        return "";
    }

    private static bool Abrir(string lan, string publica)
    {
        foreach (string url in new[] { lan, publica })
        {
            if (string.IsNullOrWhiteSpace(url)) continue;
            if (!Probar(url)) continue;

            Console.WriteLine("  Conectado a: " + url);
            if (Environment.GetEnvironmentVariable("SIGAI_SIN_ABRIR") == "1")
            {
                return true;
            }
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                return true;
            }
            catch
            {
                Console.WriteLine("  No se pudo abrir el navegador para " + url);
            }
        }
        return false;
    }

    private static bool PedirConfig(out string lan, out string publica)
    {
        lan = "";
        publica = "";

        Console.WriteLine();
        Console.WriteLine("  SIGAI - Cliente para Windows");
        Console.WriteLine("  =============================");
        Console.WriteLine("  Esta maquina se conectara al servidor maestro donde esta la base.");
        Console.WriteLine("  La direccion local funciona sin internet; la publica, desde fuera.");
        Console.WriteLine();

        Console.Write("  Red local (ej. http://ARIS:3001 o http://192.168.30.75:3001): ");
        lan = Normalizar(Console.ReadLine());

        Console.Write("  Internet (ej. https://sigai.midominio.com; Enter si no aplica): ");
        publica = Normalizar(Console.ReadLine());

        if (lan.Length == 0 && publica.Length == 0)
        {
            Console.WriteLine("  Debes indicar al menos una direccion.");
            return false;
        }

        Console.WriteLine();
        if (lan.Length > 0) Console.WriteLine("  Local:   " + (Probar(lan) ? "responde" : "no respondio ahora") + " · " + lan);
        if (publica.Length > 0) Console.WriteLine("  Internet: " + (Probar(publica) ? "responde" : "no respondio ahora") + " · " + publica);
        Console.WriteLine("  Se guardara la configuracion aunque el servidor este apagado.");
        return true;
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
                new object[] { destino });
            tipoAcceso.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, acceso,
                new object[] { Path.GetDirectoryName(destino) });
            tipoAcceso.InvokeMember("IconLocation", BindingFlags.SetProperty, null, acceso,
                new object[] { Path.Combine(Environment.SystemDirectory, "shell32.dll") + ",21" });
            tipoAcceso.InvokeMember("Description", BindingFlags.SetProperty, null, acceso,
                new object[] { "SIGAI - Acceso al servidor maestro" });
            tipoAcceso.InvokeMember("Save", BindingFlags.InvokeMethod, null, acceso, null);
        }
        catch
        {
            // Los accesos directos son opcionales.
        }
    }

    private static void InstalarCopia()
    {
        if (Environment.GetEnvironmentVariable("SIGAI_SIN_ACCESOS") == "1") return;

        try
        {
            Directory.CreateDirectory(Carpeta());
            string actual = Assembly.GetExecutingAssembly().Location;
            string destino = RutaInstalada();
            if (!string.Equals(actual, destino, StringComparison.OrdinalIgnoreCase))
            {
                File.Copy(actual, destino, true);
            }

            CrearAcceso(destino, "SIGAI",
                Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
            CrearAcceso(destino, "SIGAI",
                Environment.GetFolderPath(Environment.SpecialFolder.Programs));
        }
        catch
        {
            // Si no se puede copiar, la configuracion sigue funcionando desde el archivo actual.
        }
    }

    public static int Main(string[] args)
    {
        Console.Title = "SIGAI - Cliente";
        try { Console.OutputEncoding = Encoding.UTF8; } catch { }
        try
        {
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
        }
        catch
        {
            // HTTPS moderno no disponible en frameworks antiguos.
        }

        bool configurar = Array.Exists(
            args,
            argumento => argumento.Equals("--configurar", StringComparison.OrdinalIgnoreCase)
        );
        bool soloProbar = Array.Exists(
            args,
            argumento => argumento.Equals("--probar", StringComparison.OrdinalIgnoreCase)
        );

        try
        {
            string lan = "";
            string publica = "";
            bool tieneConfig = !configurar && LeerConfig(out lan, out publica);

            if (tieneConfig)
            {
                if (soloProbar)
                {
                    Console.WriteLine("  Local:    " + (Probar(lan) ? "OK" : "sin respuesta") + " · " + (lan.Length > 0 ? lan : "(sin configurar)"));
                    Console.WriteLine("  Internet: " + (Probar(publica) ? "OK" : "sin respuesta") + " · " + (publica.Length > 0 ? publica : "(sin configurar)"));
                    return 0;
                }

                if (Abrir(lan, publica)) return 0;

                Console.WriteLine("  No se pudo conectar con el servidor maestro.");
                Console.WriteLine("  Buscando el maestro en la red local...");
                string encontrada = Descubrir(2500);
                if (encontrada.Length > 0)
                {
                    lan = encontrada;
                    GuardarConfig(lan, publica);
                    Console.WriteLine("  Maestro encontrado: " + lan);
                    Console.WriteLine("  Se actualizo la direccion guardada.");
                    if (Abrir(lan, publica)) return 0;
                }

                Console.WriteLine("  Verifica que la maquina maestra este encendida y en la misma red.");
                if (!Preguntar("  ¿Configurar otra direccion? (s/n): "))
                {
                    Pausa();
                    return 1;
                }
            }
            else if (!configurar && !soloProbar)
            {
                Console.WriteLine("  Buscando el servidor maestro en la red local...");
                string encontrada = Descubrir(2500);
                if (encontrada.Length > 0)
                {
                    lan = encontrada;
                    publica = "";
                    GuardarConfig(lan, publica);
                    InstalarCopia();

                    Console.WriteLine();
                    Console.WriteLine("  Maestro encontrado: " + lan);
                    Console.WriteLine("  Configuracion guardada en: " + RutaConfig());
                    if (Environment.GetEnvironmentVariable("SIGAI_SIN_ACCESOS") != "1")
                    {
                        Console.WriteLine("  Acceso directo creado en el escritorio: SIGAI");
                    }
                    if (Abrir(lan, publica)) return 0;
                }
            }

            if (!PedirConfig(out lan, out publica))
            {
                Pausa();
                return 1;
            }

            GuardarConfig(lan, publica);
            InstalarCopia();

            Console.WriteLine();
            Console.WriteLine("  Configuracion guardada en: " + RutaConfig());
            if (Environment.GetEnvironmentVariable("SIGAI_SIN_ACCESOS") != "1")
            {
                Console.WriteLine("  Acceso directo creado en el escritorio: SIGAI");
            }

            if (Abrir(lan, publica)) return 0;

            Console.WriteLine();
            Console.WriteLine("  No se pudo conectar todavia. El acceso quedo guardado:");
            Console.WriteLine("  abre SIGAI cuando la maquina maestra este encendida.");
            Pausa();
            return 1;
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

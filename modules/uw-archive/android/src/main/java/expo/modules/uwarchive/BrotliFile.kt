package expo.modules.uwarchive

import java.io.File
import java.io.IOException
import java.io.InputStream
import org.brotli.dec.BrotliInputStream

internal class BrotliUnreadable(cause: Throwable?) : Exception("the file is not one whole Brotli stream", cause)

internal class BrotliTooLarge : Exception("the file decompresses to more than its limit")

private const val chunkBytes = 256 * 1024

private fun opened(source: InputStream): BrotliInputStream =
  try {
    BrotliInputStream(source, chunkBytes)
  } catch (error: IOException) {
    throw BrotliUnreadable(error)
  }

private fun decoded(input: BrotliInputStream, buffer: ByteArray): Int =
  try {
    input.read(buffer, 0, buffer.size)
  } catch (error: IOException) {
    throw BrotliUnreadable(error)
  }

internal fun decompressBrotli(from: File, to: File, maxBytes: Long): Long {
  var total = 0L
  from.inputStream().use { source ->
    opened(source).use { input ->
      to.outputStream().use { output ->
        val buffer = ByteArray(chunkBytes)
        while (true) {
          val read = decoded(input, buffer)
          if (read < 0) {
            break
          }
          total += read
          if (total > maxBytes) {
            throw BrotliTooLarge()
          }
          output.write(buffer, 0, read)
        }
      }
    }
  }
  if (total == 0L) {
    throw BrotliUnreadable(null)
  }
  return total
}

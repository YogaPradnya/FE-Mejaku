import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { useOrderStore } from '@/stores/orderStore'
import { api } from '@/api/client'

export interface ChatMessage {
  id: string
  sender: 'bot' | 'user'
  text: string
  timestamp: string
  quickReplies?: string[]
  action?: {
    type: 'link' | 'call_waiter' | 'view_menu'
    label: string
    url?: string
  }
}

export const useChatbotStore = defineStore('chatbot', () => {
  const orderStore = useOrderStore()

  const isOpen = ref(false)
  const isTyping = ref(false)
  const unreadCount = ref(1)

  const currentTable = computed(() => orderStore.table.tableNumber || '')
  const currentFloor = computed(() => orderStore.table.floor || 1)

  function tableLabel(): string {
    return currentTable.value ? `Meja ${currentTable.value}` : 'mejamu'
  }

  function createInitialMessage(table: string): ChatMessage {
    const label = table ? `Meja ${table}` : 'mejamu'
    return {
      id: 'msg-1',
      sender: 'bot',
      text: `Halo! Saya asisten cerdas MejaKu. Mau rekomendasi makanan, bantuan bayar via QRIS, atau butuh pramusaji ke **${label}**? Silakan pilih opsi cepat di bawah atau tanyakan langsung!`,
      timestamp: 'Baru saja',
      quickReplies: [
        table ? `Panggil pramusaji ke Meja ${table}` : 'Panggil pramusaji',
        'Rekomendasi makanan pedas',
        'Panduan bayar pakai QRIS',
        'Ada menu bebas gluten?',
        'Berapa lama estimasi masak?',
      ],
    }
  }

  const messages = ref<ChatMessage[]>([createInitialMessage(currentTable.value)])

  // Synchronize initial message when table changes in store
  watch(
    () => orderStore.table.tableNumber,
    (newTable) => {
      if (!newTable) return
      if (messages.value.length === 1 && messages.value[0].id === 'msg-1') {
        messages.value[0] = createInitialMessage(newTable)
      }
    }
  )

  function openChat(initialPrompt?: string) {
    isOpen.value = true
    unreadCount.value = 0
    if (initialPrompt) {
      sendMessage(initialPrompt)
    }
  }

  function closeChat() {
    isOpen.value = false
  }

  function toggleChat() {
    isOpen.value = !isOpen.value
    if (isOpen.value) {
      unreadCount.value = 0
    }
  }

  async function sendMessage(userText: string) {
    if (!userText.trim()) return

    const now = new Date()
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

    // Add user message
    messages.value.push({
      id: `user-${Date.now()}`,
      sender: 'user',
      text: userText,
      timestamp: timeStr,
    })

    // Simulate typing indicator
    isTyping.value = true

    // Check if user specifically requested waiter call
    const q = userText.toLowerCase()
    const isWaiterCall =
      q.includes('pramusaji') ||
      q.includes('panggil') ||
      q.includes('pelayan') ||
      q.includes('staf') ||
      q.includes('waiter')

    let replyText = ''
    let quickReplies: string[] | undefined
    let action: ChatMessage['action']

    if (!isWaiterCall) {
      try {
        const history = messages.value
          .filter((m) => m.id !== 'msg-1' && m.text !== userText)
          .slice(-6)
          .map((m) => ({
            role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
            content: m.text,
          }))

        const res = await api.sendChatMessage(userText, history)
        if (res.data?.reply) {
          replyText = res.data.reply
        } else if (res.reply) {
          replyText = res.reply
        }
      } catch {
        // Fallback otomatis ke rule engine lokal
      }
    }

    if (!replyText) {
      const localReply = generateAiReply(userText)
      replyText = localReply.text
      quickReplies = localReply.quickReplies
      action = localReply.action
    }

    isTyping.value = false
    messages.value.push({
      id: `bot-${Date.now()}`,
      sender: 'bot',
      text: replyText,
      timestamp: timeStr,
      quickReplies,
      action,
    })
  }

  function generateAiReply(query: string): {
    text: string
    quickReplies?: string[]
    action?: ChatMessage['action']
  } {
    const q = query.toLowerCase()
    const table = currentTable.value

    if (
      q.includes('pramusaji') ||
      q.includes('panggil') ||
      q.includes('pelayan') ||
      q.includes('staf') ||
      q.includes('waiter')
    ) {
      const label = tableLabel()
      return {
        text: `**Pramusaji Sedang Dipanggil!**\nPermintaan bantuan telah diteruskan ke stasiun kerja hall pujasera. Pramusaji kami sedang menuju **${label}** dalam 1–2 menit.`,
        quickReplies: ['Terima kasih!', 'Minta tisu & sendok tambahan', 'Status pesanan saya'],
      }
    }

    if (
      q.includes('link') ||
      q.includes('ai') ||
      q.includes('github') ||
      q.includes('source') ||
      q.includes('aplikasi') ||
      q.includes('web')
    ) {
      const label = tableLabel()
      return {
        text: `**Tentang MejaKu AI & Aplikasi:**\nMejaKu adalah sistem pemesanan kuliner berbasis web yang terhubung langsung dengan kode QR di **${label}** tanpa perlu download aplikasi!\nAnda dapat langsung menjelajahi buku menu digital kami sekarang.`,
        quickReplies: [table ? `Panggil pramusaji ke Meja ${table}` : 'Panggil pramusaji', 'Lihat Daftar Menu', 'Panduan bayar QRIS'],
        action: {
          type: 'view_menu',
          label: 'Buka Buku Menu Digital',
          url: '/menu',
        },
      }
    }

    if (
      q.includes('qris') ||
      q.includes('bayar') ||
      q.includes('transfer') ||
      q.includes('gopay') ||
      q.includes('ovo') ||
      q.includes('bca') ||
      q.includes('dana')
    ) {
      const label = tableLabel()
      return {
        text: `**Panduan Pembayaran QRIS MejaKu:**\n1. Buka aplikasi bank atau e-wallet pilihanmu.\n2. Pilih menu **Scan / Bayar / QRIS**.\n3. Arahkan kamera ponsel ke kode QR di layar pembayaran pesanan **${label}**.\n4. Konfirmasi pembayaran dan masukkan PIN Anda.\n\nStatus pembayaran akan terverifikasi otomatis dalam beberapa detik tanpa perlu unggah struk!`,
        quickReplies: ['Menuju Halaman Pembayaran', 'Bagaimana jika saldo terpotong tapi pending?'],
        action: {
          type: 'link',
          label: orderStore.currentOrder ? 'Buka Halaman Pembayaran' : 'Buka Keranjang Pesanan',
          url: orderStore.currentOrder ? `/payment/${orderStore.currentOrder.id}` : '/checkout',
        },
      }
    }

    if (
      q.includes('pedas') ||
      q.includes('sambal') ||
      q.includes('rekomendasi') ||
      q.includes('populer') ||
      q.includes('enak')
    ) {
      return {
        text: `**Rekomendasi Spesial MejaKu:**\nLihat daftar menu yang sedang tersedia beserta level pedas dan pelengkapnya langsung di buku menu digital. Kamu bisa filter berdasarkan kategori dan melihat rating pembeli lain sebelum memesan.`,
        quickReplies: [table ? `Panggil pramusaji ke Meja ${table}` : 'Panggil pramusaji', 'Lihat Menu Lengkap'],
        action: {
          type: 'view_menu',
          label: 'Buka Buku Menu Digital',
          url: '/menu',
        },
      }
    }

    if (
      q.includes('pisah') ||
      q.includes('catatan') ||
      q.includes('alergi') ||
      q.includes('gluten') ||
      q.includes('kacang')
    ) {
      const label = tableLabel()
      return {
        text: `**Preferensi & Catatan Dapur:**\nTentu bisa! Di halaman Checkout, Anda dapat mengisi kolom **Catatan Khusus** seperti *"Sambal dipisah"* atau *"Tanpa kacang karena alergi"*.\n\nKoki mitra dapur kami akan membaca catatan ini sebelum meracik hidangan untuk **${label}**.`,
        quickReplies: ['Lanjut ke Checkout', 'Menu lain yang ramah alergi'],
        action: {
          type: 'link',
          label: 'Buka Keranjang Checkout',
          url: '/checkout',
        },
      }
    }

    if (
      q.includes('lama') ||
      q.includes('estimasi') ||
      q.includes('waktu') ||
      q.includes('masak') ||
      q.includes('kapan')
    ) {
      const label = tableLabel()
      return {
        text: `**Estimasi Waktu Penyajian:**\nRata-rata waktu masak di mitra dapur kami adalah **15–20 menit**. Pesanan akan diantar langsung oleh staf ke **${label}** begitu siap.`,
        quickReplies: ['Cek Status Pesanan', table ? `Panggil pramusaji ke Meja ${table}` : 'Panggil pramusaji'],
        action: {
          type: 'link',
          label: orderStore.currentOrder ? 'Lihat Status Pesanan' : 'Lihat Daftar Menu',
          url: orderStore.currentOrder ? `/orders/${orderStore.currentOrder.id}/confirmation` : '/menu',
        },
      }
    }

    // Default friendly assistant fallback
    return {
      text: `Terima kasih atas pertanyaannya! Untuk bantuan seputar menu, kustomisasi pesanan, atau konfirmasi di **${tableLabel()}**, Anda dapat menggunakan opsi cepat di bawah atau memberi tahu staf kami langsung.`,
      quickReplies: [
        table ? `Panggil pramusaji ke Meja ${table}` : 'Panggil pramusaji',
        'Rekomendasi menu terpopuler',
        'Panduan bayar QRIS',
      ],
    }
  }

  return {
    isOpen,
    isTyping,
    unreadCount,
    messages,
    currentTable,
    currentFloor,
    openChat,
    closeChat,
    toggleChat,
    sendMessage,
  }
})

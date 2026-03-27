# WhatsApp AI Moderator Bot

AI-powered WhatsApp moderator bot for job/vacancy groups with automatic content filtering, user warnings, and admin controls.

## Features

- 🤖 **AI-Powered Moderation** - Uses DeepSeek AI for smart message filtering
- 📸 **Media Filtering** - Automatically removes photos, videos, audio, and documents
- 🔗 **Link Blocking** - Blocks social media, casino, and commercial links
- 💬 **Chat Filtering** - Removes short messages and spam
- 👑 **Admin Commands** - Full control via WhatsApp commands
- ✨ **Whitelist System** - VIP users with no restrictions
- 📊 **Warning System** - 3 warnings before ban
- 🧪 **Test Mode** - Test messages before sending

## Admin Commands

| Command | Description |
|---------|-------------|
| `!admin` | Show admin panel |
| `!stats` | Show statistics |
| `!warnings` | Show user warnings |
| `!clearwarnings` | Clear all warnings |
| `!whitelist` | Show whitelist |
| `!whitelistadd [number]` | Add to whitelist |
| `!whitelistremove [number]` | Remove from whitelist |
| `!addcasino [site]` | Add casino to blacklist |
| `!addsocial [site]` | Add social media to blacklist |
| `!addcommercial [word]` | Add commercial keyword |
| `!test [message]` | Test moderation |
| `!clearcontext` | Clear AI context |

## Installation

### Prerequisites
- Node.js (v16+)
- Python (3.8+)
- DeepSeek API key (optional)

### Step 1: Clone the repository
```bash
git clone https://github.com/yourusername/whatsapp-ai-moderator.git
cd whatsapp-ai-moderator# whatsapp-ai-moderator

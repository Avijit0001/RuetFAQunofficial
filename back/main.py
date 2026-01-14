from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from google import genai
from typing import List, Optional
import httpx
from bs4 import BeautifulSoup
import re
import os

# Configure Gemini API with latest syntax
GEMINI_API_KEY = ""  # Replace with your actual API key
os.environ["GOOGLE_API_KEY"] = GEMINI_API_KEY
client = genai.Client(api_key=GEMINI_API_KEY)

app = FastAPI(
    title="RUET FAQ Assistant API",
    description="Intelligent FAQ Assistant for Rajshahi University of Engineering & Technology",
    version="1.0.0"
)

# CORS middleware to allow frontend requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic models
class ChatMessage(BaseModel):
    message: str
    conversation_history: Optional[List[dict]] = []

class ChatResponse(BaseModel):
    response: str
    sources: Optional[List[str]] = []

# RUET Website Context - This will be used to provide context to the AI
RUET_CONTEXT = """
You are an intelligent FAQ assistant for Rajshahi University of Engineering & Technology (RUET).

RUET Overview:
- RUET is the 2nd oldest prestigious public Engineering University of Bangladesh
- Established in 1964 as Rajshahi Engineering College
- Converted to Bangladesh Institute of Technology (BIT), Rajshahi in 1986
- Upgraded to RUET in September 2003
- Located in Rajshahi, about 250 km north-west of Dhaka
- Website: https://www.ruet.ac.bd/

Vision:
To produce highly-skilled human resources through engineering and technology focused education and research in order to contribute to the socio-economic development of the country.

Mission:
- To produce technologically-sound professional human resources with high moral and ethical values
- To create a conducive environment for high standard higher education, research and innovation
- To create opportunities for multidimensional academic collaboration
- To provide advice and recommendations to solve scientific and technical issues
- To contribute in policy formulation for sustainable socio-economic development

Campus Details:
- Located in urban area of Rajshahi adjoining Dhaka-Rajshahi highway
- About 4 km from railway station and bus terminal
- About 8 km from Shah Makhdum Airport Rajshahi
- Has 14 departments including engineering and sciences
- Enrolls 725 students annually for undergraduate programs
- About 3000 students total (undergraduate and postgraduate)
- Over 200 faculty members
- Medium of instruction: English

Departments:
- Mechanical Engineering
- Electrical & Electronic Engineering (EEE)
- Civil Engineering
- Computer Science & Engineering (CSE)
- Electronics & Telecommunication Engineering (ETE)
- Electronics & Communication Engineering (ECE)
- And other engineering and science departments

Facilities:
- Student dormitories on campus
- Medical centre for indoor medical facilities
- Central Library
- IICT (Institute of Information and Communication Technology)
- Cafeteria and canteen
- Guest house
- Research laboratories

Contact Information:
- IICT Email: director@iict.ruet.ac.bd
- Location: Rajshahi, Bangladesh
- Distance from Dhaka: 250 km (5 hours by car, 6 hours by bus, 6.5 hours by train, 30 minutes by air)

Important Sections:
- IQAC (Internal Quality Assurance Cell)
- ICT Cell: https://www.ict-cell.ruet.ac.bd/
- Central Library: https://library.ruet.ac.bd/
- DSW (Dean of Student Welfare)
- Admission Portal: https://admission.ruet.ac.bd
- Sustainability: https://sustainability.ruet.ac.bd/

Programs:
- Undergraduate (B.Sc. Engineering)
- Postgraduate (M.Sc. Engg., M. Engg., M.Phil, PhD)

Weather:
- Summer (May-October): 25-40°C, hot and humid
- Winter (November-April): 8-20°C, moderate

When answering questions:
1. Be professional and formal in tone
2. Provide accurate information based on the context above
3. If you don't have specific information, acknowledge it and suggest visiting the official website
4. Be helpful and student-friendly
5. Provide relevant links when applicable
6. Answer in a clear, structured manner
"""

async def fetch_ruet_website_content(url: str = "https://www.ruet.ac.bd/") -> str:
    """
    Fetch content from RUET website for real-time information
    """
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            if response.status_code == 200:
                soup = BeautifulSoup(response.text, 'html.parser')
                # Remove script and style elements
                for script in soup(["script", "style"]):
                    script.decompose()
                text = soup.get_text()
                # Clean up whitespace
                lines = (line.strip() for line in text.splitlines())
                chunks = (phrase.strip() for line in lines for phrase in line.split("  "))
                text = ' '.join(chunk for chunk in chunks if chunk)
                return text[:5000]  # Limit to first 5000 characters
            return ""
    except Exception as e:
        print(f"Error fetching website: {e}")
        return ""

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "RUET FAQ Assistant API",
        "version": "1.0.0",
        "endpoints": {
            "chat": "/api/chat",
            "health": "/api/health"
        }
    }

@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "service": "RUET FAQ Assistant"}

@app.post("/api/chat", response_model=ChatResponse)
async def chat(chat_message: ChatMessage):
    """
    Main chat endpoint for answering questions about RUET
    """
    try:
        user_message = chat_message.message.strip()
        
        if not user_message:
            raise HTTPException(status_code=400, detail="Message cannot be empty")
        
        # Build conversation context
        conversation_context = RUET_CONTEXT + "\n\n"
        
        # Add conversation history if available
        if chat_message.conversation_history:
            conversation_context += "Previous conversation:\n"
            for msg in chat_message.conversation_history[-5:]:  # Last 5 messages
                role = msg.get("role", "user")
                content = msg.get("content", "")
                conversation_context += f"{role}: {content}\n"
            conversation_context += "\n"
        
        # Create the prompt
        prompt = f"""{conversation_context}

User Question: {user_message}

Please provide a helpful, accurate, and professional response based on the RUET information provided. 
If the question is about current events, notices, or real-time information, acknowledge that you're providing 
general information and suggest checking the official website for the most up-to-date details.
"""
        
        # Generate response using Gemini with latest client syntax
        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash",  # Using latest Gemini 2.0 Flash model
                contents=prompt
            )
            
            if not response or not response.text:
                raise HTTPException(status_code=500, detail="Failed to generate response from AI model")
                
        except Exception as gen_error:
            print(f"Error generating content: {gen_error}")
            raise HTTPException(status_code=500, detail=f"AI generation error: {str(gen_error)}")
        
        # Extract relevant sources/links from the response
        sources = []
        if "admission" in user_message.lower():
            sources.append("https://admission.ruet.ac.bd")
        if "library" in user_message.lower():
            sources.append("https://library.ruet.ac.bd/")
        if "ict" in user_message.lower() or "iict" in user_message.lower():
            sources.append("https://www.ict-cell.ruet.ac.bd/")
        
        # Always include main website
        sources.append("https://www.ruet.ac.bd/")
        
        return ChatResponse(
            response=response.text,
            sources=list(set(sources))  # Remove duplicates
        )
        
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in chat endpoint: {e}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")

@app.post("/api/feedback")
async def submit_feedback(feedback: dict):
    """
    Endpoint to collect user feedback
    """
    try:
        # In a production environment, you would store this in a database
        print(f"Feedback received: {feedback}")
        return {"status": "success", "message": "Thank you for your feedback!"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
